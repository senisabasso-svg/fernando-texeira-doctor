/**
 * Normaliza celulares de 8 dígitos (9xxxxxxx) → 09xxxxxxx.
 *   npx tsx scripts/normalize-uy-mobile-phones.ts
 *   npx tsx scripts/normalize-uy-mobile-phones.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { normalizeUyPhone } from '../src/lib/phone'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  const rows = await prisma.patient.findMany({
    where: { deletedAt: null, phone: { not: null } },
    select: { id: true, phone: true },
  })
  let updated = 0
  for (const row of rows) {
    const next = normalizeUyPhone(row.phone)
    if (!next || next === row.phone) continue
    console.log(JSON.stringify({ id: row.id, from: row.phone, to: next }))
    if (apply) {
      await prisma.patient.update({ where: { id: row.id }, data: { phone: next } })
      updated++
    }
  }
  console.log({ apply, wouldOrDid: apply ? updated : 'dry-run' })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
