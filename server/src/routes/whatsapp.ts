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
  metadata?: { phone_number_id?: string }
  messages?: WaTextMessage[]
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
 * Recepción de mensajes.
 * Compatible con el formato Cloud API de Meta.
 * Si faltan WHATSAPP_TOKEN / PHONE_NUMBER_ID, igual loguea y responde 200
 * (útil mientras configurás el trial del BSP).
 */
whatsappRouter.post('/webhook', async (req, res) => {
  // Siempre ACK rápido para que Meta/BSP no reintente en loop
  res.sendStatus(200)

  try {
    const body = req.body as {
      object?: string
      entry?: Array<{ changes?: Array<{ value?: WaChangeValue }> }>
    }

    const changes = body.entry?.flatMap((e) => e.changes ?? []) ?? []
    for (const change of changes) {
      const value = change.value
      const phoneNumberId = value?.metadata?.phone_number_id || env.whatsappPhoneNumberId
      const messages = value?.messages ?? []

      for (const msg of messages) {
        if (msg.type !== 'text' || !msg.text?.body?.trim()) continue

        const from = msg.from
        const text = msg.text.body.trim()
        const sessionId = `wa:${from}`

        let reply: string
        try {
          reply = await generateClinicReply({
            history: [],
            userText: text,
            channel: 'whatsapp',
          })
        } catch (err) {
          reply =
            err instanceof Error
              ? err.message
              : 'El agente está en desarrollo — volvé a intentar en unos momentos.'
          await prisma.chatLog.create({
            data: { question: text, answer: `[error] ${reply}`, sessionId },
          })
          continue
        }

        await prisma.chatLog.create({
          data: { question: text, answer: reply, sessionId },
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
  }
}
