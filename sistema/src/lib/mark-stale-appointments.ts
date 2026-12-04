import type { AppointmentStatus, PrismaClient } from '@prisma/client'
import { combineClinicDateTime } from '@/lib/tz'

type Db = Pick<PrismaClient, 'appointment'>

/** Turnos de días previos aún SCHEDULED/CONFIRMED → UNREGISTERED (BUG-10). */
export async function markStaleScheduledUnregistered(
  prisma: Db,
  opts?: { beforeDateIso?: string },
) {
  const cutoff = opts?.beforeDateIso
    ? combineClinicDateTime(opts.beforeDateIso, '00:00')
    : combineClinicDateTime(
        new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
        '00:00',
      )

  const statuses: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED']
  const where = {
    deletedAt: null as null,
    status: { in: statuses },
    startsAt: { lt: cutoff },
  }

  const count = await prisma.appointment.count({ where })
  if (count === 0) return { updated: 0, cutoff }
  const res = await prisma.appointment.updateMany({
    where,
    data: { status: 'UNREGISTERED' },
  })
  return { updated: res.count, cutoff }
}
