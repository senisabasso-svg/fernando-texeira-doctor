'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { DEFAULT_WORK_HOURS_BY_DAY, type DayHours } from '@/lib/settings'

const dayHoursSchema = z.object({
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
})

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
  workHoursByDay: z.record(z.string(), dayHoursSchema).optional(),
})

export async function updateSettings(input: z.infer<typeof schema>) {
  const session = await requireRole('ADMIN')
  const data = schema.parse(input)

  const hoursMap: Record<string, DayHours> = {}
  for (const day of data.workDays) {
    const key = String(day)
    const fromForm = data.workHoursByDay?.[key]
    const hours = fromForm ?? DEFAULT_WORK_HOURS_BY_DAY[key] ?? {
      start: data.workStartTime,
      end: data.workEndTime,
    }
    if (hours.end <= hours.start) {
      throw new Error(`El horario del día ${key} es inválido (fin ≤ inicio).`)
    }
    hoursMap[key] = hours
  }

  // Compat: bloque único = min start / max end de los días activos
  const starts = Object.values(hoursMap).map((h) => h.start).sort()
  const ends = Object.values(hoursMap).map((h) => h.end).sort()
  const workStartTime = starts[0] ?? data.workStartTime
  const workEndTime = ends[ends.length - 1] ?? data.workEndTime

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
      workStartTime,
      workEndTime,
      workHoursByDay: hoursMap,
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
      workStartTime,
      workEndTime,
      workHoursByDay: hoursMap,
      defaultSlotMinutes: data.defaultSlotMinutes,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Settings',
      entityId: '1',
      changes: { clinicName: data.clinicName, workHoursByDay: hoursMap },
    },
  })

  revalidatePath('/configuracion')
  revalidatePath('/agenda')
  revalidatePath('/')
}
