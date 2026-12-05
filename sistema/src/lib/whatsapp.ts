import { prisma } from '@/lib/prisma'
import { generateClinicReply, transcribeAudio } from '@/lib/gemini'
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
const MAX_AUDIO_BYTES = 8 * 1024 * 1024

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
  audio?: {
    id: string
    mime_type?: string
    sha256?: string
    voice?: boolean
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
      const image = await downloadWhatsAppMedia(msg.image.id, {
        maxBytes: MAX_IMAGE_BYTES,
        fallbackMime: 'image/jpeg',
        label: 'Imagen',
      })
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

  if (msg.type === 'audio' && msg.audio?.id) {
    console.log(`[whatsapp] inbound audio from=${from} voice=${Boolean(msg.audio.voice)}`)
    try {
      const audio = await downloadWhatsAppMedia(msg.audio.id, {
        maxBytes: MAX_AUDIO_BYTES,
        fallbackMime: 'audio/ogg',
        label: 'Audio',
        // Gemini espera mime limpio (sin "; codecs=opus")
        normalizeMime: normalizeAudioMime,
      })
      console.log(
        `[whatsapp] audio downloaded bytes≈${Math.round((audio.base64.length * 3) / 4)} mime=${audio.mimeType}`,
      )
      // 1) STT aparte  2) el agente de turnos trabaja solo con el texto
      const transcript = await transcribeAudio(audio)
      console.log(`[whatsapp] audio transcript from=${from}: ${transcript.slice(0, 120)}`)
      await handleInbound({
        from,
        sessionId,
        phoneNumberId,
        userText: transcript,
        logQuestion: `[audio] ${transcript}`,
      })
    } catch (err) {
      console.error('[whatsapp] audio download/process failed', err)
      const reply =
        'No pude escuchar bien ese audio. ¿Podés mandarlo de nuevo un poco más claro o escribirme el mensaje en texto?'
      await prisma.chatLog.create({
        data: {
          question: '[audio]',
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
      body: 'Puedo leer textos, fotos y audios. Mandame un mensaje, una imagen o una nota de voz y te ayudo.',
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
  audio?: { mimeType: string; base64: string }
}) {
  console.log(`[whatsapp] inbound from=${input.from} text=${input.userText.slice(0, 80)}`)

  const { checkRateLimit } = await import('@/lib/rate-limit')
  const rl = checkRateLimit(`wa:phone:${input.from}`, { limit: 40, windowMs: 60 * 60 * 1000 })
  if (!rl.ok) {
    const body =
      'Recibimos muchos mensajes seguidos. Esperá un rato y volvé a escribir, o llamá al 4733 4971.'
    await prisma.chatLog.create({
      data: {
        question: input.logQuestion,
        answer: `[rate-limit] ${body}`,
        sessionId: input.sessionId,
      },
    })
    if (siteEnv.whatsappToken && input.phoneNumberId) {
      await sendWhatsAppText({
        phoneNumberId: input.phoneNumberId,
        to: input.from,
        body,
      })
    }
    return
  }

  const history = await loadWhatsAppHistory(input.sessionId)

  let reply: string
  let isError = false
  try {
    const { randomUUID } = await import('crypto')
    reply = await generateClinicReply({
      history,
      userText: input.userText,
      channel: 'whatsapp',
      image: input.image,
      audio: input.audio,
      contactPhone: input.from,
      sessionId: input.sessionId,
      toolMode: 'public',
      correlationId: randomUUID(),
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

function normalizeAudioMime(raw: string): string {
  const base = raw.split(';')[0]!.trim().toLowerCase()
  if (base === 'audio/opus' || base === 'audio/ogg' || base.startsWith('audio/')) {
    // WhatsApp voice notes suelen ser ogg/opus
    if (base === 'audio/opus') return 'audio/ogg'
    return base
  }
  return 'audio/ogg'
}

async function downloadWhatsAppMedia(
  mediaId: string,
  opts: {
    maxBytes: number
    fallbackMime: string
    label: string
    normalizeMime?: (mime: string) => string
  },
): Promise<{ mimeType: string; base64: string }> {
  if (!siteEnv.whatsappToken) throw new Error(`Falta WHATSAPP_TOKEN para bajar ${opts.label.toLowerCase()}`)

  const metaRes = await fetch(`${siteEnv.whatsappApiBase.replace(/\/$/, '')}/${mediaId}`, {
    headers: { Authorization: `Bearer ${siteEnv.whatsappToken}` },
  })
  if (!metaRes.ok) {
    throw new Error(`media meta ${metaRes.status}: ${await metaRes.text()}`)
  }

  const meta = (await metaRes.json()) as { url?: string; mime_type?: string; file_size?: number }
  if (!meta.url) throw new Error('Meta no devolvió URL de media')
  if (meta.file_size && meta.file_size > opts.maxBytes) {
    throw new Error(`${opts.label} demasiado grande`)
  }

  const binRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${siteEnv.whatsappToken}` },
  })
  if (!binRes.ok) throw new Error(`media download ${binRes.status}`)

  const buf = Buffer.from(await binRes.arrayBuffer())
  if (buf.byteLength > opts.maxBytes) throw new Error(`${opts.label} demasiado grande`)

  const rawMime = meta.mime_type || binRes.headers.get('content-type') || opts.fallbackMime
  const mimeType = (opts.normalizeMime ?? ((m: string) => m.split(';')[0]!.trim()))(rawMime)
  return {
    mimeType,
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
    take: 12,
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
