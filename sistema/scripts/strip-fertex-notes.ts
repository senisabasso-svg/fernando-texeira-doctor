/**
 * BUG-30 — Limpia metadatos fertexApptId de notas de turnos.
 *   npx tsx scripts/strip-fertex-notes.ts
 *   npx tsx scripts/strip-fertex-notes.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { stripMigrationNotes } from '../src/lib/migration-notes'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  const rows = await prisma.appointment.findMany({
    where: {
      deletedAt: null,
      OR: [
        { notes: { contains: 'fertexApptId', mode: 'insensitive' } },
        { notes: { contains: 'fertexPatientId', mode: 'insensitive' } },
      ],
    },
    select: { id: true, notes: true },
  })
  let updated = 0
  for (const row of rows) {
    const next = stripMigrationNotes(row.notes)
    if (next === row.notes) continue
    console.log(JSON.stringify({ id: row.id, from: row.notes, to: next }))
    if (apply) {
      await prisma.appointment.update({ where: { id: row.id }, data: { notes: next } })
      updated++
    }
  }
  console.log({ apply, candidates: rows.length, updated: apply ? updated : 'dry-run' })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
