import { randomUUID } from 'crypto'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { DEV_ERROR, generateClinicReply, hasGeminiKey } from '@/lib/gemini'
import { checkRateLimit } from '@/lib/rate-limit'

const bodySchema = z.object({
  message: z.string().trim().min(1).max(4000),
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

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return Response.json({ error: 'No autenticado' }, { status: 401 })
  }
  // Chatbox flotante + /asistente: admin / doctor / asistente.
  const role = session.user.role
  if (role !== 'ADMIN' && role !== 'DOCTOR' && role !== 'ASSISTANT') {
    return Response.json({ error: 'Sin permiso' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: 'Mensaje inválido' }, { status: 400 })
  }
  if (!hasGeminiKey()) {
    return Response.json({ error: DEV_ERROR }, { status: 503 })
  }

  const correlationId = randomUUID()
  const rl = checkRateLimit(`assistant:user:${session.user.id}`, {
    limit: 40,
    windowMs: 60_000,
  })
  if (!rl.ok) {
    return Response.json(
      { error: 'Demasiados mensajes. Esperá un momento.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  try {
    const reply = await generateClinicReply({
      history: parsed.data.history ?? [],
      userText: parsed.data.message,
      channel: 'admin',
      toolMode: 'admin',
      sessionId: `admin:${session.user.id}`,
      correlationId,
    })
    return Response.json({ reply, correlationId })
  } catch (err) {
    console.error('[assistant]', err)
    return Response.json({ error: DEV_ERROR, correlationId }, { status: 503 })
  }
}
