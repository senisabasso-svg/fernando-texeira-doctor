'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { AppointmentStatus } from '@prisma/client'
import { addMinutes } from 'date-fns'
import { prisma } from '@/lib/prisma'
import { requirePathAccess, requireSession } from '@/lib/auth-guards'
import { combineClinicDateTime, clinicDateInput, clinicTimeInput, formatClinic } from '@/lib/tz'
import { getSettings, isWorkDay, parseTimeToMinutes } from '@/lib/settings'
import { patientFullName } from '@/lib/patients'

const statusEnum = z.enum([
  'SCHEDULED',
  'CONFIRMED',
  'ATTENDED',
  'NO_SHOW',
  'CANCELLED',
  'UNREGISTERED',
])

const baseSchema = z.object({
  patientId: z.number().int().positive(),
  doctorId: z.string().min(1),
  categoryId: z.number().int().positive().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  status: statusEnum.optional(),
  isImportant: z.boolean().optional(),
  notes: z.string().trim().max(5000).optional().or(z.literal('')),
  forceOverlap: z.boolean().optional(),
})

export type OverlapInfo = {
  id: number
  label: string
  startsAt: string
  endsAt: string
  nearestSlot?: { date: string; startTime: string; endTime: string } | null
}

function emptyToNull(v?: string) {
  const t = v?.trim()
  return t ? t : null
}

function revalidateAgenda() {
  revalidatePath('/')
  revalidatePath('/agenda')
  revalidatePath('/agenda/dia')
  revalidatePath('/pacientes')
}

async function findOverlap(
  doctorId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: number,
): Promise<OverlapInfo | null> {
  const clash = await prisma.appointment.findFirst({
    where: {
      doctorId,
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    include: {
      patient: { select: { firstName: true, lastName: true } },
    },
    orderBy: { startsAt: 'asc' },
  })
  if (!clash) return null

  const nearestSlot = await findNearestSlot(doctorId, startsAt, endsAt.getTime() - startsAt.getTime())

  return {
    id: clash.id,
    label: `${patientFullName(clash.patient)} · ${formatClinic(clash.startsAt, 'dd/MM HH:mm')}–${formatClinic(clash.endsAt, 'HH:mm')}`,
    startsAt: clash.startsAt.toISOString(),
    endsAt: clash.endsAt.toISOString(),
    nearestSlot,
  }
}

async function findNearestSlot(
  doctorId: string,
  preferredStart: Date,
  durationMs: number,
) {
  const settings = await getSettings()
  const durationMin = Math.max(15, Math.round(durationMs / 60000))
  const workStart = parseTimeToMinutes(settings.workStartTime)
  const workEnd = parseTimeToMinutes(settings.workEndTime)

  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const day = addMinutes(preferredStart, dayOffset * 24 * 60)
    if (!isWorkDay(settings.workDays, day)) continue
    const dateStr = clinicDateInput(day)
    const startMinute = dayOffset === 0
      ? Math.max(workStart, parseTimeToMinutes(clinicTimeInput(preferredStart)))
      : workStart

    for (let m = startMinute; m + durationMin <= workEnd; m += 15) {
      const startTime = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
      const endM = m + durationMin
      const endTime = `${String(Math.floor(endM / 60)).padStart(2, '0')}:${String(endM % 60).padStart(2, '0')}`
      const startsAt = combineClinicDateTime(dateStr, startTime)
      const endsAt = combineClinicDateTime(dateStr, endTime)
      const clash = await prisma.appointment.findFirst({
        where: {
          doctorId,
          deletedAt: null,
          status: { not: AppointmentStatus.CANCELLED },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
        select: { id: true },
      })
      if (!clash) {
        return { date: dateStr, startTime, endTime }
      }
    }
  }
  return null
}

function outsideWorkWarning(startsAt: Date, endsAt: Date, settings: Awaited<ReturnType<typeof getSettings>>) {
  const warnings: string[] = []
  if (!isWorkDay(settings.workDays, startsAt)) {
    warnings.push('La fecha cae fuera de los días laborables configurados.')
  }
  const startM = parseTimeToMinutes(clinicTimeInput(startsAt))
  const endM = parseTimeToMinutes(clinicTimeInput(endsAt))
  const workStart = parseTimeToMinutes(settings.workStartTime)
  const workEnd = parseTimeToMinutes(settings.workEndTime)
  if (startM < workStart || endM > workEnd) {
    warnings.push(
      `El horario queda fuera de la atención (${settings.workStartTime}–${settings.workEndTime}).`,
    )
  }
  return warnings
}

export async function createAppointment(input: z.infer<typeof baseSchema>) {
  const session = await requirePathAccess('/agenda')
  const data = baseSchema.parse(input)
  const startsAt = combineClinicDateTime(data.date, data.startTime)
  const endsAt = combineClinicDateTime(data.date, data.endTime)
  if (endsAt <= startsAt) throw new Error('La hora de fin debe ser posterior a la de inicio.')

  const patient = await prisma.patient.findFirst({
    where: { id: data.patientId, deletedAt: null },
    select: { id: true, doctorId: true },
  })
  if (!patient) throw new Error('Paciente no encontrado.')

  const settings = await getSettings()
  const warnings = outsideWorkWarning(startsAt, endsAt, settings)
  const { withDoctorScheduleLock, findOverlapInTx } = await import('@/lib/appointment-lock')

  const locked = await withDoctorScheduleLock(data.doctorId, async (tx) => {
    if (!data.forceOverlap) {
      const clash = await findOverlapInTx(tx, data.doctorId, startsAt, endsAt)
      if (clash) {
        const nearestSlot = await findNearestSlot(
          data.doctorId,
          startsAt,
          endsAt.getTime() - startsAt.getTime(),
        )
        return {
          ok: false as const,
          overlap: {
            id: clash.id,
            label: `${patientFullName(clash.patient)} · ${formatClinic(clash.startsAt, 'dd/MM HH:mm')}–${formatClinic(clash.endsAt, 'HH:mm')}`,
            startsAt: clash.startsAt.toISOString(),
            endsAt: clash.endsAt.toISOString(),
            nearestSlot,
          },
        }
      }
    }

    const created = await tx.appointment.create({
      data: {
        patientId: data.patientId,
        doctorId: data.doctorId,
        categoryId: data.categoryId ?? null,
        startsAt,
        endsAt,
        status: data.status ?? 'SCHEDULED',
        isImportant: data.isImportant ?? false,
        notes: emptyToNull(data.notes),
        createdById: session.user.id,
        updatedById: session.user.id,
      },
    })

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: 'CREATE',
        entity: 'Appointment',
        entityId: String(created.id),
        changes: { patientId: data.patientId, startsAt, endsAt },
      },
    })

    return { ok: true as const, id: created.id }
  })

  if (!locked.ok) {
    return { ok: false as const, overlap: locked.overlap, warnings: [] as string[] }
  }

  revalidateAgenda()
  revalidatePath(`/pacientes/${data.patientId}/turnos`)
  return { ok: true as const, id: locked.id, warnings, overlap: null }
}

export async function updateAppointment(
  id: number,
  input: z.infer<typeof baseSchema>,
) {
  const session = await requirePathAccess('/agenda')
  const data = baseSchema.parse(input)
  const startsAt = combineClinicDateTime(data.date, data.startTime)
  const endsAt = combineClinicDateTime(data.date, data.endTime)
  if (endsAt <= startsAt) throw new Error('La hora de fin debe ser posterior a la de inicio.')

  const existing = await prisma.appointment.findFirst({
    where: { id, deletedAt: null },
  })
  if (!existing) throw new Error('Turno no encontrado.')

  const settings = await getSettings()
  const warnings = outsideWorkWarning(startsAt, endsAt, settings)
  const prevStatus = existing.status
  const nextStatus = data.status ?? existing.status
  const { withDoctorScheduleLock, findOverlapInTx } = await import('@/lib/appointment-lock')

  const locked = await withDoctorScheduleLock(data.doctorId, async (tx) => {
    if (!data.forceOverlap) {
      const clash = await findOverlapInTx(tx, data.doctorId, startsAt, endsAt, id)
      if (clash) {
        const nearestSlot = await findNearestSlot(
          data.doctorId,
          startsAt,
          endsAt.getTime() - startsAt.getTime(),
        )
        return {
          ok: false as const,
          overlap: {
            id: clash.id,
            label: `${patientFullName(clash.patient)} · ${formatClinic(clash.startsAt, 'dd/MM HH:mm')}–${formatClinic(clash.endsAt, 'HH:mm')}`,
            startsAt: clash.startsAt.toISOString(),
            endsAt: clash.endsAt.toISOString(),
            nearestSlot,
          },
        }
      }
    }

    await tx.appointment.update({
      where: { id },
      data: {
        patientId: data.patientId,
        doctorId: data.doctorId,
        categoryId: data.categoryId ?? null,
        startsAt,
        endsAt,
        status: nextStatus,
        isImportant: data.isImportant ?? false,
        notes: emptyToNull(data.notes),
        updatedById: session.user.id,
      },
    })

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: 'UPDATE',
        entity: 'Appointment',
        entityId: String(id),
        changes: {
          startsAt,
          endsAt,
          status: nextStatus,
          ...(prevStatus !== nextStatus ? { statusFrom: prevStatus } : {}),
        },
      },
    })

    return { ok: true as const, id }
  })

  if (!locked.ok) {
    return { ok: false as const, overlap: locked.overlap, warnings: [] as string[] }
  }

  revalidateAgenda()
  revalidatePath(`/pacientes/${data.patientId}/turnos`)
  return { ok: true as const, id, warnings, overlap: null }
}

export async function rescheduleAppointment(input: {
  id: number
  date: string
  startTime: string
  endTime: string
  forceOverlap?: boolean
}) {
  const existing = await prisma.appointment.findFirst({
    where: { id: input.id, deletedAt: null },
  })
  if (!existing) throw new Error('Turno no encontrado.')

  return updateAppointment(input.id, {
    patientId: existing.patientId,
    doctorId: existing.doctorId,
    categoryId: existing.categoryId,
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    status: existing.status,
    isImportant: existing.isImportant,
    notes: existing.notes ?? '',
    forceOverlap: input.forceOverlap,
  })
}

export async function updateAppointmentStatus(id: number, status: AppointmentStatus) {
  const session = await requireSession()
  await requirePathAccess('/agenda')

  const existing = await prisma.appointment.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, status: true, patientId: true },
  })
  if (!existing) throw new Error('Turno no encontrado.')

  await prisma.appointment.update({
    where: { id },
    data: { status, updatedById: session.user.id },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: String(id),
      changes: { statusFrom: existing.status, status },
    },
  })

  revalidateAgenda()
  revalidatePath(`/pacientes/${existing.patientId}/turnos`)
}

/** Cierra días previos: SCHEDULED/CONFIRMED → UNREGISTERED (BUG-10). */
export async function closePastUnmarkedAppointments() {
  const session = await requirePathAccess('/agenda')
  const { markStaleScheduledUnregistered } = await import('@/lib/mark-stale-appointments')
  const result = await markStaleScheduledUnregistered(prisma)
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: 'bulk',
      changes: { action: 'mark_stale_unregistered', updated: result.updated },
    },
  })
  revalidateAgenda()
  return result
}

export async function softDeleteAppointment(id: number) {
  const session = await requirePathAccess('/agenda')
  const existing = await prisma.appointment.findFirst({
    where: { id, deletedAt: null },
    include: { patient: { select: { firstName: true, lastName: true } } },
  })
  if (!existing) throw new Error('Turno no encontrado.')

  await prisma.appointment.update({
    where: { id },
    data: { deletedAt: new Date(), updatedById: session.user.id },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'SOFT_DELETE',
      entity: 'Appointment',
      entityId: String(id),
      changes: {
        patient: patientFullName(existing.patient),
        startsAt: existing.startsAt,
      },
    },
  })

  revalidateAgenda()
  revalidatePath(`/pacientes/${existing.patientId}/turnos`)
}

export async function checkAppointmentWarnings(input: {
  doctorId: string
  date: string
  startTime: string
  endTime: string
  excludeId?: number
}) {
  await requirePathAccess('/agenda')
  const startsAt = combineClinicDateTime(input.date, input.startTime)
  const endsAt = combineClinicDateTime(input.date, input.endTime)
  if (endsAt <= startsAt) {
    return { overlap: null, warnings: ['La hora de fin debe ser posterior a la de inicio.'] }
  }
  const settings = await getSettings()
  const overlap = await findOverlap(input.doctorId, startsAt, endsAt, input.excludeId)
  return { overlap, warnings: outsideWorkWarning(startsAt, endsAt, settings) }
}
