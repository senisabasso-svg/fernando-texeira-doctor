/**
 * BUG-07 — Desactiva procedimientos activos con precio 0 (duplicados acentuados).
 *
 *   npx tsx scripts/deactivate-zero-price-procedures.ts
 *   npx tsx scripts/deactivate-zero-price-procedures.ts --apply
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  const rows = await prisma.procedure.findMany({
    where: { isActive: true, price: 0 },
    select: { id: true, name: true, price: true },
  })
  console.log(apply ? 'MODE: APPLY' : 'MODE: DRY-RUN')
  for (const r of rows) {
    console.log(JSON.stringify(r))
    if (apply) {
      await prisma.procedure.update({ where: { id: r.id }, data: { isActive: false } })
    }
  }
  console.log({ count: rows.length })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
