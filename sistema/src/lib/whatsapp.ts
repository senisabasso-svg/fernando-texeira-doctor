import { prisma } from '@/lib/prisma'
import { generateClinicReply } from '@/lib/gemini'
import { saveWhatsAppPatientMedia } from '@/lib/patient-media'
import { siteEnv } from '@/lib/site-env'
import {
  finishWhatsAppWamid,
  markWhatsAppInboundProcessing,
  takeWhatsAppInboundJobs,
  withWhatsAppPhoneLock,
  type WaInboundPayload,
} from '@/lib/whatsapp-inbound'

const MAX_IMAGE_BYTES = 4 * 1024 * 1024

type WaTextMessage = {
  from: string
  id: string
  timestamp?: string
  type: string
  text?: { body: string }
  image?: {
    id: string
    mime_type?: string
    caption?: string
    sha256?: string
  }
}

export function verifyWhatsAppWebhook(url: URL) {
  const mode = String(url.searchParams.get('hub.mode') ?? '')
  const token = String(url.searchParams.get('hub.verify_token') ?? '')
  const challenge = String(url.searchParams.get('hub.challenge') ?? '')
  if (mode === 'subscribe' && siteEnv.whatsappVerifyToken && token === siteEnv.whatsappVerifyToken) {
    return challenge
  }
  return null
}

/** Procesa la cola persistida (nuevos + pending/stale). */
export async function processWhatsAppInboundQueue(preferWamids: string[] = []) {
  const jobs = await takeWhatsAppInboundJobs(preferWamids)
  console.log(
    `[whatsapp] process queue jobs=${jobs.length} prefer=${preferWamids.length} token=${Boolean(siteEnv.whatsappToken)}`,
  )

  for (const job of jobs) {
    const payload = job.payload as WaInboundPayload | null
    const message = (payload?.message ?? null) as WaTextMessage | null
    const phone = job.phone || message?.from || ''
    const phoneNumberId =
      job.phoneNumberId ||
      payload?.phoneNumberId ||
      siteEnv.whatsappPhoneNumberId ||
      ''

    if (!message || !phone) {
      console.warn(`[whatsapp] job sin payload/phone wamid=${job.wamid}`)
      await finishWhatsAppWamid(job.wamid, 'failed')
      continue
    }

    try {
      await markWhatsAppInboundProcessing(job.wamid)
      await withWhatsAppPhoneLock(phone, async () => {
        await dispatchInboundMessage({
          msg: { ...message, from: phone, id: job.wamid },
          phoneNumberId,
        })
      })
      await finishWhatsAppWamid(job.wamid, 'done')
    } catch (err) {
      console.error('[whatsapp] inbound processing failed', job.wamid, err)
      await finishWhatsAppWamid(job.wamid, 'failed')
    }
  }
}

async function dispatchInboundMessage(input: {
  msg: WaTextMessage
  phoneNumberId: string
}) {
  const { msg, phoneNumberId } = input
  const from = msg.from
  const sessionId = `wa:${from}`

  if (msg.type === 'text' && msg.text?.body?.trim()) {
    await handleInbound({
      from,
      sessionId,
      phoneNumberId,
      userText: msg.text.body.trim(),
      logQuestion: msg.text.body.trim(),
    })
    return
  }

  if (msg.type === 'image' && msg.image?.id) {
    const caption = msg.image.caption?.trim() || ''
    console.log(`[whatsapp] inbound image from=${from} caption=${caption.slice(0, 80)}`)
    try {
      const image = await downloadWhatsAppImage(msg.image.id)
      try {
        await saveWhatsAppPatientMedia({
          fromPhone: from,
          image,
          caption,
          waMessageId: msg.id,
          sessionId,
        })
      } catch (persistErr) {
        console.error('[whatsapp] failed to persist image in DB', persistErr)
      }
      await handleInbound({
        from,
        sessionId,
        phoneNumberId,
        userText: caption || 'Te mando esta foto',
        logQuestion: caption ? `[foto] ${caption}` : '[foto]',
        image,
      })
    } catch (err) {
      console.error('[whatsapp] image download failed', err)
      const reply =
        'No pude ver bien esa imagen. ¿Podés mandarla de nuevo un poco más clara o contarme qué te preocupa? También podés pedir turno para evaluación.'
      await prisma.chatLog.create({
        data: {
          question: caption ? `[foto] ${caption}` : '[foto]',
          answer: `[error] ${reply}`,
          sessionId,
        },
      })
      if (siteEnv.whatsappToken && phoneNumberId) {
        await sendWhatsAppText({ phoneNumberId, to: from, body: reply })
      }
    }
    return
  }

  console.log(`[whatsapp] skip unsupported type=${msg.type}`)
  if (siteEnv.whatsappToken && phoneNumberId && from) {
    await sendWhatsAppText({
      phoneNumberId,
      to: from,
      body: 'Por ahora puedo leer textos y fotos. Mandame un mensaje o una imagen y te ayudo.',
    })
  }
}

async function handleInbound(input: {
  from: string
  sessionId: string
  phoneNumberId: string
  userText: string
  logQuestion: string
  image?: { mimeType: string; base64: string }
}) {
  console.log(`[whatsapp] inbound from=${input.from} text=${input.userText.slice(0, 80)}`)
  const history = await loadWhatsAppHistory(input.sessionId)

  let reply: string
  let isError = false
  try {
    reply = await generateClinicReply({
      history,
      userText: input.userText,
      channel: 'whatsapp',
      image: input.image,
      contactPhone: input.from,
      toolMode: 'public',
    })
  } catch (err) {
    isError = true
    reply =
      err instanceof Error
        ? err.message
        : 'El agente está en desarrollo — volvé a intentar en unos momentos.'
    console.error('[whatsapp] gemini error', err)
  }

  await prisma.chatLog.create({
    data: {
      question: input.logQuestion,
      answer: isError ? `[error] ${reply}` : reply,
      sessionId: input.sessionId,
    },
  })

  if (siteEnv.whatsappToken && input.phoneNumberId) {
    await sendWhatsAppText({
      phoneNumberId: input.phoneNumberId,
      to: input.from,
      body: reply,
    })
  } else {
    console.warn(
      '[whatsapp] Mensaje recibido y logueado, pero faltan WHATSAPP_TOKEN / PHONE_NUMBER_ID para responder.',
    )
  }
}

async function downloadWhatsAppImage(mediaId: string): Promise<{ mimeType: string; base64: string }> {
  if (!siteEnv.whatsappToken) throw new Error('Falta WHATSAPP_TOKEN para bajar la imagen')

  const metaRes = await fetch(`${siteEnv.whatsappApiBase.replace(/\/$/, '')}/${mediaId}`, {
    headers: { Authorization: `Bearer ${siteEnv.whatsappToken}` },
  })
  if (!metaRes.ok) {
    throw new Error(`media meta ${metaRes.status}: ${await metaRes.text()}`)
  }

  const meta = (await metaRes.json()) as { url?: string; mime_type?: string; file_size?: number }
  if (!meta.url) throw new Error('Meta no devolvió URL de media')
  if (meta.file_size && meta.file_size > MAX_IMAGE_BYTES) {
    throw new Error('Imagen demasiado grande')
  }

  const binRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${siteEnv.whatsappToken}` },
  })
  if (!binRes.ok) throw new Error(`media download ${binRes.status}`)

  const buf = Buffer.from(await binRes.arrayBuffer())
  if (buf.byteLength > MAX_IMAGE_BYTES) throw new Error('Imagen demasiado grande')

  const mimeType = meta.mime_type || binRes.headers.get('content-type') || 'image/jpeg'
  return {
    mimeType: mimeType.split(';')[0]!.trim(),
    base64: buf.toString('base64'),
  }
}

async function loadWhatsAppHistory(sessionId: string) {
  const rows = await prisma.chatLog.findMany({
    where: {
      sessionId,
      NOT: { answer: { startsWith: '[error]' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { question: true, answer: true },
  })

  const history: Array<{ role: 'user' | 'model'; text: string }> = []
  for (const row of rows.reverse()) {
    if (row.question.trim()) history.push({ role: 'user', text: row.question })
    if (row.answer?.trim()) history.push({ role: 'model', text: row.answer })
  }
  return history
}

async function sendWhatsAppText(input: {
  phoneNumberId: string
  to: string
  body: string
}) {
  const url = `${siteEnv.whatsappApiBase.replace(/\/$/, '')}/${input.phoneNumberId}/messages`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${siteEnv.whatsappToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: input.to,
      type: 'text',
      text: { body: input.body },
    }),
  })

  if (!response.ok) {
    const detail = await response.text()
    console.error('[whatsapp] send failed', response.status, detail)
  } else {
    console.log(`[whatsapp] send ok to=${input.to}`)
  }
}
