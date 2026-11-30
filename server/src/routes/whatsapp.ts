import { Router } from 'express'
import { env } from '../env.js'
import { generateClinicReply } from '../lib/gemini.js'
import { prisma } from '../prisma.js'

export const whatsappRouter = Router()

const MAX_IMAGE_BYTES = 4 * 1024 * 1024

type WaTextMessage = {
  from: string
  id: string
  timestamp: string
  type: string
  text?: { body: string }
  image?: {
    id: string
    mime_type?: string
    caption?: string
    sha256?: string
  }
}

type WaChangeValue = {
  messaging_product?: string
  metadata?: { phone_number_id?: string; display_phone_number?: string }
  messages?: WaTextMessage[]
  statuses?: unknown[]
}

type WaChange = {
  field?: string
  value?: WaChangeValue
}

/**
 * Verificación del webhook (Meta / BSP).
 * GET ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
 */
whatsappRouter.get('/webhook', (req, res) => {
  const mode = String(req.query['hub.mode'] ?? '')
  const token = String(req.query['hub.verify_token'] ?? '')
  const challenge = String(req.query['hub.challenge'] ?? '')

  if (mode === 'subscribe' && env.whatsappVerifyToken && token === env.whatsappVerifyToken) {
    res.status(200).send(challenge)
    return
  }

  res.sendStatus(403)
})

/**
 * Recepción de mensajes — Cloud API de Meta.
 * ACK 200 inmediato; luego Gemini + respuesta.
 * Soporta texto e imágenes.
 */
whatsappRouter.post('/webhook', async (req, res) => {
  res.sendStatus(200)

  try {
    const values = extractMessageValues(req.body)
    console.log(
      `[whatsapp] webhook POST values=${values.length} token=${Boolean(env.whatsappToken)} phoneId=${Boolean(env.whatsappPhoneNumberId)}`,
    )

    for (const value of values) {
      const messages = value.messages ?? []
      if (!messages.length) {
        if (value.statuses?.length) console.log('[whatsapp] status update ignored')
        continue
      }

      const phoneNumberId = env.whatsappPhoneNumberId || value.metadata?.phone_number_id || ''

      for (const msg of messages) {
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
          continue
        }

        if (msg.type === 'image' && msg.image?.id) {
          const caption = msg.image.caption?.trim() || ''
          console.log(`[whatsapp] inbound image from=${from} caption=${caption.slice(0, 80)}`)

          try {
            const image = await downloadWhatsAppImage(msg.image.id)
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
            if (env.whatsappToken && phoneNumberId) {
              await sendWhatsAppText({ phoneNumberId, to: from, body: reply })
            }
          }
          continue
        }

        console.log(`[whatsapp] skip unsupported type=${msg.type}`)
        if (env.whatsappToken && phoneNumberId && from) {
          await sendWhatsAppText({
            phoneNumberId,
            to: from,
            body: 'Por ahora puedo leer textos y fotos. Mandame un mensaje o una imagen y te ayudo.',
          })
        }
      }
    }
  } catch (err) {
    console.error('[whatsapp] webhook error', err)
  }
})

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

  if (env.whatsappToken && input.phoneNumberId) {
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
  if (!env.whatsappToken) throw new Error('Falta WHATSAPP_TOKEN para bajar la imagen')

  const metaRes = await fetch(`${env.whatsappApiBase.replace(/\/$/, '')}/${mediaId}`, {
    headers: { Authorization: `Bearer ${env.whatsappToken}` },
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
    headers: { Authorization: `Bearer ${env.whatsappToken}` },
  })
  if (!binRes.ok) {
    throw new Error(`media download ${binRes.status}`)
  }

  const buf = Buffer.from(await binRes.arrayBuffer())
  if (buf.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('Imagen demasiado grande')
  }

  const mimeType = meta.mime_type || binRes.headers.get('content-type') || 'image/jpeg'
  return {
    mimeType: mimeType.split(';')[0]!.trim(),
    base64: buf.toString('base64'),
  }
}

/** Últimos turnos del mismo número (para que no “olvide” la conversación). */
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

/** Soporta envelope Cloud API y el payload de “Probar” de Meta. */
function extractMessageValues(body: unknown): WaChangeValue[] {
  if (!body || typeof body !== 'object') return []

  const root = body as {
    object?: string
    entry?: Array<{ changes?: WaChange[] }>
    field?: string
    value?: WaChangeValue
  }

  const fromEntry =
    root.entry?.flatMap((e) => e.changes ?? []).map((c) => c.value).filter(Boolean) ?? []

  if (fromEntry.length) return fromEntry as WaChangeValue[]

  if (root.field === 'messages' && root.value) return [root.value]

  return []
}

async function sendWhatsAppText(input: {
  phoneNumberId: string
  to: string
  body: string
}) {
  const url =
    env.whatsappApiBase.replace(/\/$/, '') +
    `/${input.phoneNumberId}/messages`

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.whatsappToken}`,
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
