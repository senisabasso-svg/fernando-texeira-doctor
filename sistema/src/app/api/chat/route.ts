import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { DEV_ERROR, generateClinicReply, hasGeminiKey } from '@/lib/gemini'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { ensureSiteSeed } from '@/lib/site-seed'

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

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function POST(req: Request) {
  await ensureSiteSeed()
  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return jsonCors(req, { error: 'Mensaje inválido' }, { status: 400 })
  }

  if (!hasGeminiKey()) {
    return jsonCors(req, { error: DEV_ERROR }, { status: 503 })
  }

  const { message, sessionId, history = [] } = parsed.data

  try {
    const reply = await generateClinicReply({
      history,
      userText: message,
      channel: 'web',
      toolMode: 'public',
      sessionId: sessionId || null,
    })

    await prisma.chatLog.create({
      data: { question: message, answer: reply, sessionId },
    })

    return jsonCors(req, { reply })
  } catch (err) {
    const msg = err instanceof Error ? err.message : DEV_ERROR
    await prisma.chatLog.create({
      data: {
        question: message,
        answer: `[error] ${msg}`,
        sessionId,
      },
    })
    return jsonCors(req, { error: DEV_ERROR }, { status: 503 })
  }
}
