import { ensureAgendaCategoryColors } from '../src/lib/sync-appointment-category-colors'
import { prisma } from '../src/lib/prisma'

async function main() {
  // forzar re-sync aunque el flag interno diga ya corrido
  // (módulo fresco en este proceso)
  await ensureAgendaCategoryColors()
  const rows = await prisma.appointmentCategory.findMany({
    orderBy: { name: 'asc' },
    select: { name: true, color: true, isActive: true },
  })
  for (const r of rows) {
    console.log(`${r.isActive ? '·' : 'x'} ${r.name} ${r.color}`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
