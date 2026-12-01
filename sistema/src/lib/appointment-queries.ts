import type { AppointmentStatus, Prisma } from '@prisma/client'
import { prisma } from './prisma'

export const appointmentListInclude = {
  patient: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      documentId: true,
      phone: true,
      doctorId: true,
    },
  },
  category: { select: { id: true, name: true, color: true } },
  doctor: { select: { id: true, name: true } },
} satisfies Prisma.AppointmentInclude

export async function listAppointmentsInRange(opts: {
  start: Date
  end: Date
  doctorId?: string
  categoryId?: number
  status?: AppointmentStatus
}) {
  return prisma.appointment.findMany({
    where: {
      deletedAt: null,
      startsAt: { gte: opts.start, lt: opts.end },
      ...(opts.doctorId ? { doctorId: opts.doctorId } : {}),
      ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
      ...(opts.status ? { status: opts.status } : {}),
    },
    include: appointmentListInclude,
    orderBy: { startsAt: 'asc' },
  })
}

export function serializeAppointment(
  a: Awaited<ReturnType<typeof listAppointmentsInRange>>[number],
) {
  return {
    id: a.id,
    patientId: a.patientId,
    doctorId: a.doctorId,
    categoryId: a.categoryId,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    status: a.status,
    isImportant: a.isImportant,
    notes: a.notes,
    patient: a.patient,
    category: a.category,
    doctor: a.doctor,
  }
}
