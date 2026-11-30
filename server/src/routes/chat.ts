import { Router } from 'express'
import { z } from 'zod'
import { DEV_ERROR, generateClinicReply, hasGeminiKey } from '../lib/gemini.js'
import { prisma } from '../prisma.js'

export const chatRouter = Router()

const bodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  sessionId: z.string().trim().max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().trim().min(1).max(8000),
      }),
    )
    .max(40)
    .optional(),
})

chatRouter.get('/status', (_req, res) => {
  res.json({ ready: hasGeminiKey() })
})

chatRouter.post('/', async (req, res) => {
  const parsed = bodySchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Mensaje inválido' })
    return
  }

  if (!hasGeminiKey()) {
    res.status(503).json({ error: DEV_ERROR })
    return
  }

  const { message, sessionId, history = [] } = parsed.data

  try {
    const reply = await generateClinicReply({
      history,
      userText: message,
      channel: 'web',
    })

    await prisma.chatLog.create({
      data: {
        question: message,
        answer: reply,
        sessionId,
      },
    })

    res.json({ reply })
  } catch (err) {
    const msg = err instanceof Error ? err.message : DEV_ERROR
    await prisma.chatLog.create({
      data: {
        question: message,
        answer: `[error] ${msg}`,
        sessionId,
      },
    })
    res.status(503).json({ error: DEV_ERROR })
  }
})
