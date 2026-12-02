import { z } from 'zod'
import { auth } from '@/lib/auth'
import { canAccessClinical } from '@/lib/roles'
import { DEV_ERROR, generateClinicReply, hasGeminiKey } from '@/lib/gemini'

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
  // Chatbox flotante + /asistente: staff clínico (admin/doctor/asistente).
  if (
    !canAccessClinical(session.user.role) ||
    session.user.role === 'LAB' ||
    session.user.role === 'ACCOUNTANT'
  ) {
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

  try {
    const reply = await generateClinicReply({
      history: parsed.data.history ?? [],
      userText: parsed.data.message,
      channel: 'admin',
      toolMode: 'admin',
    })
    return Response.json({ reply })
  } catch (err) {
    console.error('[assistant]', err)
    return Response.json({ error: DEV_ERROR }, { status: 503 })
  }
}
