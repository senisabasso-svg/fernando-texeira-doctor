import { Router } from 'express'
import { env } from '../env.js'
import { generateClinicReply } from '../lib/gemini.js'
import { prisma } from '../prisma.js'

export const whatsappRouter = Router()

type WaTextMessage = {
  from: string
  id: string
  timestamp: string
  type: string
  text?: { body: string }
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

      // Preferí el ID de Railway: el test de Meta manda phone_number_id falso
      const phoneNumberId = env.whatsappPhoneNumberId || value.metadata?.phone_number_id || ''

      for (const msg of messages) {
        if (msg.type !== 'text' || !msg.text?.body?.trim()) {
          console.log(`[whatsapp] skip non-text type=${msg.type}`)
          continue
        }

        const from = msg.from
        const text = msg.text.body.trim()
        const sessionId = `wa:${from}`
        console.log(`[whatsapp] inbound from=${from} text=${text.slice(0, 80)}`)

        const history = await loadWhatsAppHistory(sessionId)

        let reply: string
        let isError = false
        try {
          reply = await generateClinicReply({
            history,
            userText: text,
            channel: 'whatsapp',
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
            question: text,
            answer: isError ? `[error] ${reply}` : reply,
            sessionId,
          },
        })

        if (env.whatsappToken && phoneNumberId) {
          await sendWhatsAppText({
            phoneNumberId,
            to: from,
            body: reply,
          })
        } else {
          console.warn(
            '[whatsapp] Mensaje recibido y logueado, pero faltan WHATSAPP_TOKEN / PHONE_NUMBER_ID para responder.',
          )
        }
      }
    }
  } catch (err) {
    console.error('[whatsapp] webhook error', err)
  }
})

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

  // Test UI a veces manda { field: "messages", value: {...} }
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
