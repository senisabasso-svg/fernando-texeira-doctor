/**
 * BUG-10 — Turnos pasados aún en SCHEDULED/CONFIRMED → UNREGISTERED.
 *
 *   npx tsx scripts/mark-stale-scheduled-unregistered.ts
 *   npx tsx scripts/mark-stale-scheduled-unregistered.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { markStaleScheduledUnregistered } from '../src/lib/mark-stale-appointments'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  if (!apply) {
    const cutoff = new Date()
    cutoff.setHours(0, 0, 0, 0)
    const count = await prisma.appointment.count({
      where: {
        deletedAt: null,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        startsAt: { lt: cutoff },
      },
    })
    console.log('MODE: DRY-RUN', { count, cutoff: cutoff.toISOString() })
    return
  }
  const result = await markStaleScheduledUnregistered(prisma)
  console.log('MODE: APPLY', { updated: result.updated, cutoff: result.cutoff.toISOString() })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
