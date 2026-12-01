'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'

const schema = z.object({
  clinicName: z.string().trim().min(1).max(120),
  headline: z.string().trim().max(160).optional().or(z.literal('')),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email inválido.'),
  currencySymbol: z.string().trim().min(1).max(5),
  defaultDiscountType: z.enum(['PERCENTAGE', 'AMOUNT']),
  workDays: z.array(z.number().int().min(1).max(7)).min(1),
  workStartTime: z.string().regex(/^\d{2}:\d{2}$/),
  workEndTime: z.string().regex(/^\d{2}:\d{2}$/),
  defaultSlotMinutes: z.number().int().min(5).max(240),
})

export async function updateSettings(input: z.infer<typeof schema>) {
  const session = await requireRole('ADMIN')
  const data = schema.parse(input)
  if (data.workEndTime <= data.workStartTime) {
    throw new Error('El horario de fin debe ser posterior al de inicio.')
  }

  await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      clinicName: data.clinicName,
      headline: data.headline || null,
      address: data.address || null,
      phone: data.phone || null,
      email: data.email || null,
      currencySymbol: data.currencySymbol,
      defaultDiscountType: data.defaultDiscountType,
      workDays: data.workDays,
      workStartTime: data.workStartTime,
      workEndTime: data.workEndTime,
      defaultSlotMinutes: data.defaultSlotMinutes,
    },
    update: {
      clinicName: data.clinicName,
      headline: data.headline || null,
      address: data.address || null,
      phone: data.phone || null,
      email: data.email || null,
      currencySymbol: data.currencySymbol,
      defaultDiscountType: data.defaultDiscountType,
      workDays: data.workDays,
      workStartTime: data.workStartTime,
      workEndTime: data.workEndTime,
      defaultSlotMinutes: data.defaultSlotMinutes,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Settings',
      entityId: '1',
      changes: { clinicName: data.clinicName },
    },
  })

  revalidatePath('/configuracion')
  revalidatePath('/agenda')
  revalidatePath('/')
}
