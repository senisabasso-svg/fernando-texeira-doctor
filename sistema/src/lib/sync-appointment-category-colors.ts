import { prisma } from '@/lib/prisma'
import {
  FERTEX_CATEGORY_COLORS,
  buildCategoryColorLookup,
  normalizeCategoryKey,
} from '@/lib/appointment-category-colors'

let synced = false

/**
 * Alinea colores de categorías con la paleta Fertex (pedido del consultorio).
 * Idempotente; corre una vez por proceso.
 */
export async function ensureAgendaCategoryColors() {
  if (synced) return
  const lookup = buildCategoryColorLookup()
  const rows = await prisma.appointmentCategory.findMany({
    select: { id: true, name: true, color: true },
  })

  let updated = 0
  for (const row of rows) {
    const wanted = lookup.get(normalizeCategoryKey(row.name))
    if (!wanted) continue
    if (row.color.toUpperCase() === wanted.toUpperCase()) continue
    await prisma.appointmentCategory.update({
      where: { id: row.id },
      data: { color: wanted },
    })
    updated += 1
  }

  // Asegura que existan las categorías clave del papelito (si faltan)
  for (const cat of FERTEX_CATEGORY_COLORS) {
    const existing = await prisma.appointmentCategory.findFirst({
      where: {
        OR: [
          { name: cat.name },
          ...(cat.aliases ?? []).map((a) => ({ name: a })),
        ],
      },
      select: { id: true },
    })
    if (existing) continue
    await prisma.appointmentCategory.create({
      data: { name: cat.name, color: cat.color, isActive: true },
    })
    updated += 1
  }

  if (updated > 0) {
    console.log(`[agenda-colors] categorías alineadas a Fertex: ${updated}`)
  }
  synced = true
}
