import { AppointmentStatus, type Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

/**
 * Serializa altas/movimientos de agenda por doctor (WA + panel).
 * pg_advisory_xact_lock se libera al commit/rollback de la transacción.
 */
export async function withDoctorScheduleLock<T>(
  doctorId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const key = `doctor-schedule:${doctorId}`
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`
      return fn(tx)
    },
    { maxWait: 15_000, timeout: 30_000 },
  )
}

/** Overlap dentro de la misma transacción (después del lock). */
export async function findOverlapInTx(
  tx: Prisma.TransactionClient,
  doctorId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: number,
) {
  return tx.appointment.findFirst({
    where: {
      doctorId,
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    include: { patient: { select: { firstName: true, lastName: true } } },
    orderBy: { startsAt: 'asc' },
  })
}
