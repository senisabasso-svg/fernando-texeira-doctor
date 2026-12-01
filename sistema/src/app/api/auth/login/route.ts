import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { signSiteToken } from '@/lib/site-auth'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { ensureSiteSeed } from '@/lib/site-seed'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function POST(req: Request) {
  await ensureSiteSeed()
  const body = await req.json().catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return jsonCors(req, { error: 'Email o contraseña inválidos' }, { status: 400 })
  }

  const admin = await prisma.siteAdmin.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  })
  if (!admin) {
    return jsonCors(req, { error: 'Credenciales incorrectas' }, { status: 401 })
  }

  const ok = await bcrypt.compare(parsed.data.password, admin.passwordHash)
  if (!ok) {
    return jsonCors(req, { error: 'Credenciales incorrectas' }, { status: 401 })
  }

  const token = signSiteToken({ sub: admin.id, email: admin.email })
  return jsonCors(req, { token, email: admin.email })
}
