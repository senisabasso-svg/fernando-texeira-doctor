import { randomUUID } from 'crypto'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { DEV_ERROR, generateClinicReply, hasGeminiKey } from '@/lib/gemini'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { ensureSiteSeed } from '@/lib/site-seed'
import { normalizeOrMintSessionId } from '@/lib/agent-session-bind'
import { checkRateLimit, pruneRateLimitBuckets } from '@/lib/rate-limit'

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

function clientIp(req: Request): string {
  const xf = req.headers.get('x-forwarded-for') || ''
  const first = xf.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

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

  const { message, history = [] } = parsed.data
  const sessionId = normalizeOrMintSessionId(parsed.data.sessionId, 'web')
  const correlationId = randomUUID()
  const ip = clientIp(req)

  pruneRateLimitBuckets()
  const byIp = checkRateLimit(`chat:ip:${ip}`, { limit: 30, windowMs: 60_000 })
  const bySession = checkRateLimit(`chat:session:${sessionId}`, {
    limit: 20,
    windowMs: 60_000,
  })
  if (!byIp.ok || !bySession.ok) {
    const retry = Math.max(byIp.retryAfterSec, bySession.retryAfterSec)
    return jsonCors(
      req,
      {
        error: 'Demasiados mensajes. Esperá un momento y volvé a intentar.',
        code: 'RATE_LIMITED',
        sessionId,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retry) },
      },
    )
  }

  try {
    const reply = await generateClinicReply({
      history,
      userText: message,
      channel: 'web',
      toolMode: 'public',
      sessionId,
      correlationId,
    })

    await prisma.chatLog.create({
      data: { question: message, answer: reply, sessionId },
    })

    return jsonCors(req, { reply, sessionId, correlationId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : DEV_ERROR
    await prisma.chatLog.create({
      data: {
        question: message,
        answer: `[error] ${msg}`,
        sessionId,
      },
    })
    return jsonCors(req, { error: DEV_ERROR, sessionId }, { status: 503 })
  }
}
