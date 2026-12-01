'use server'

import { revalidatePath } from 'next/cache'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { Role } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole, requireSession } from '@/lib/auth-guards'

const roleEnum = z.enum(['ADMIN', 'DOCTOR', 'ASSISTANT', 'ACCOUNTANT', 'LAB'])

const userBaseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  role: roleEnum,
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  specialty: z.string().trim().max(120).optional().or(z.literal('')),
  licenseId: z.string().trim().max(60).optional().or(z.literal('')),
  isActive: z.boolean(),
})

const createSchema = userBaseSchema.extend({
  password: z.string().min(8).max(100),
})

const updateSchema = userBaseSchema.extend({
  id: z.string().min(1),
})

function emptyToNull(v?: string) {
  const t = v?.trim()
  return t ? t : null
}

export async function createUser(input: z.infer<typeof createSchema>) {
  await requireRole('ADMIN')
  const data = createSchema.parse(input)
  const email = data.email.toLowerCase()

  const exists = await prisma.user.findUnique({ where: { email } })
  if (exists && !exists.deletedAt) {
    throw new Error('Ya existe un usuario con ese email.')
  }

  const passwordHash = await bcrypt.hash(data.password, 12)
  await prisma.user.create({
    data: {
      name: data.name,
      email,
      role: data.role,
      phone: emptyToNull(data.phone),
      address: emptyToNull(data.address),
      specialty: data.role === 'DOCTOR' ? emptyToNull(data.specialty) : null,
      licenseId: data.role === 'DOCTOR' ? emptyToNull(data.licenseId) : null,
      isActive: data.isActive,
      passwordHash,
    },
  })

  await prisma.auditLog.create({
    data: {
      action: 'CREATE',
      entity: 'User',
      entityId: email,
      changes: { email, role: data.role },
    },
  })

  revalidatePath('/usuarios')
}

export async function updateUser(input: z.infer<typeof updateSchema>) {
  const session = await requireRole('ADMIN')
  const data = updateSchema.parse(input)
  const email = data.email.toLowerCase()

  if (data.id === session.user.id && !data.isActive) {
    throw new Error('No podés desactivarte a vos mismo.')
  }

  const other = await prisma.user.findFirst({
    where: { email, NOT: { id: data.id }, deletedAt: null },
  })
  if (other) throw new Error('Ya existe un usuario con ese email.')

  await prisma.user.update({
    where: { id: data.id },
    data: {
      name: data.name,
      email,
      role: data.role,
      phone: emptyToNull(data.phone),
      address: emptyToNull(data.address),
      specialty: data.role === 'DOCTOR' ? emptyToNull(data.specialty) : null,
      licenseId: data.role === 'DOCTOR' ? emptyToNull(data.licenseId) : null,
      isActive: data.isActive,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'User',
      entityId: data.id,
      changes: { email, role: data.role, isActive: data.isActive },
    },
  })

  revalidatePath('/usuarios')
}

export async function deactivateUser(id: string) {
  const session = await requireRole('ADMIN')
  if (id === session.user.id) throw new Error('No podés desactivarte a vos mismo.')

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw new Error('Usuario no encontrado.')

  await prisma.user.update({
    where: { id },
    data: { isActive: false },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      changes: { isActive: false },
    },
  })

  revalidatePath('/usuarios')
}

const passwordSchema = z.object({
  userId: z.string().min(1),
  newPassword: z.string().min(8).max(100),
})

export async function adminSetUserPassword(input: z.infer<typeof passwordSchema>) {
  const session = await requireRole('ADMIN')
  const data = passwordSchema.parse(input)
  const passwordHash = await bcrypt.hash(data.newPassword, 12)
  await prisma.user.update({
    where: { id: data.userId },
    data: { passwordHash },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'User',
      entityId: data.userId,
      changes: { password: 'changed' },
    },
  })
}

const profilePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: z.string().min(8).max(100),
})

export async function changeOwnPassword(input: z.infer<typeof profilePasswordSchema>) {
  const session = await requireSession()
  const data = profilePasswordSchema.parse(input)
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { passwordHash: true },
  })
  if (!user) throw new Error('Usuario no encontrado.')

  const ok = await bcrypt.compare(data.currentPassword, user.passwordHash)
  if (!ok) throw new Error('La contraseña actual no es correcta.')

  const passwordHash = await bcrypt.hash(data.newPassword, 12)
  await prisma.user.update({
    where: { id: session.user.id },
    data: { passwordHash },
  })
}
