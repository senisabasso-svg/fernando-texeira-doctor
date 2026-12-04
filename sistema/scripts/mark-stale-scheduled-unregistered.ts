/**
 * BUG-10 — Turnos pasados aún en SCHEDULED/CONFIRMED → UNREGISTERED.
 *
 *   npx tsx scripts/mark-stale-scheduled-unregistered.ts
 *   npx tsx scripts/mark-stale-scheduled-unregistered.ts --apply
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  const cutoff = new Date()
  // Solo días civiles anteriores (antes de hoy 00:00 Montevideo approx via UTC-3 noon yesterday)
  cutoff.setHours(0, 0, 0, 0)

  const statuses = ['SCHEDULED', 'CONFIRMED'] as Array<'SCHEDULED' | 'CONFIRMED'>
  const where = {
    deletedAt: null,
    status: { in: statuses },
    startsAt: { lt: cutoff },
  }

  const count = await prisma.appointment.count({ where })
  console.log(apply ? 'MODE: APPLY' : 'MODE: DRY-RUN', { count, cutoff: cutoff.toISOString() })

  if (apply && count > 0) {
    const res = await prisma.appointment.updateMany({
      where,
      data: { status: 'UNREGISTERED' },
    })
    console.log({ updated: res.count })
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
