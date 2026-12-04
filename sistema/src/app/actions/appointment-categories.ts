'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { namesMatchNormalized } from '@/lib/normalize-text'

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color inválido.'),
  isActive: z.boolean(),
})

async function assertUniqueColor(color: string, excludeId?: number) {
  const other = await prisma.appointmentCategory.findFirst({
    where: {
      color: { equals: color, mode: 'insensitive' },
      isActive: true,
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true, name: true },
  })
  if (other) {
    throw new Error(`El color ya está en uso por la categoría «${other.name}».`)
  }
}

export async function createAppointmentCategory(input: z.infer<typeof schema>) {
  const session = await requireRole('ADMIN')
  const data = schema.parse(input)
  if (data.isActive) await assertUniqueColor(data.color)

  const allNames = await prisma.appointmentCategory.findMany({ select: { id: true, name: true } })
  const exists = allNames.find((c) => namesMatchNormalized(c.name, data.name))
  if (exists) throw new Error(`Ya existe una categoría equivalente: «${exists.name}».`)

  const created = await prisma.appointmentCategory.create({ data })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'AppointmentCategory',
      entityId: String(created.id),
      changes: data,
    },
  })
  revalidatePath('/agenda/categorias')
  revalidatePath('/agenda')
}

export async function updateAppointmentCategory(
  id: number,
  input: z.infer<typeof schema>,
) {
  const session = await requireRole('ADMIN')
  const data = schema.parse(input)
  if (data.isActive) await assertUniqueColor(data.color, id)

  const others = await prisma.appointmentCategory.findMany({
    where: { NOT: { id } },
    select: { id: true, name: true },
  })
  const otherName = others.find((c) => namesMatchNormalized(c.name, data.name))
  if (otherName) throw new Error(`Ya existe una categoría equivalente: «${otherName.name}».`)

  await prisma.appointmentCategory.update({ where: { id }, data })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'AppointmentCategory',
      entityId: String(id),
      changes: data,
    },
  })
  revalidatePath('/agenda/categorias')
  revalidatePath('/agenda')
}

export async function deactivateAppointmentCategory(id: number) {
  const session = await requireRole('ADMIN')
  const used = await prisma.appointment.count({
    where: { categoryId: id, deletedAt: null },
  })
  if (used > 0) {
    await prisma.appointmentCategory.update({
      where: { id },
      data: { isActive: false },
    })
  } else {
    await prisma.appointmentCategory.update({
      where: { id },
      data: { isActive: false },
    })
  }
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'AppointmentCategory',
      entityId: String(id),
      changes: { isActive: false },
    },
  })
  revalidatePath('/agenda/categorias')
  revalidatePath('/agenda')
}
