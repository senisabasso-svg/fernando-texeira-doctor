/**
 * BUG-08 — Desactiva categorías duplicadas por nombre normalizado y reasigna colores únicos.
 *   npx tsx scripts/dedupe-appointment-categories.ts
 *   npx tsx scripts/dedupe-appointment-categories.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { normalizeKey } from '../src/lib/normalize-text'

const prisma = new PrismaClient()

const PALETTE = [
  '#0f766e',
  '#1d4ed8',
  '#b45309',
  '#be123c',
  '#7c3aed',
  '#0369a1',
  '#15803d',
  '#a16207',
  '#9f1239',
  '#4338ca',
  '#0e7490',
  '#c2410c',
  '#4d7c0f',
  '#db2777',
  '#475569',
  '#0891b2',
  '#65a30d',
  '#e11d48',
  '#2563eb',
  '#d97706',
  '#059669',
  '#9333ea',
  '#ea580c',
  '#0284c7',
  '#dc2626',
  '#16a34a',
  '#ca8a04',
]

async function main() {
  const apply = process.argv.includes('--apply')
  const cats = await prisma.appointmentCategory.findMany({
    include: { _count: { select: { appointments: true } } },
    orderBy: { id: 'asc' },
  })

  const byKey = new Map<string, typeof cats>()
  for (const c of cats) {
    const key = normalizeKey(c.name)
    const list = byKey.get(key) ?? []
    list.push(c)
    byKey.set(key, list)
  }

  let deactivated = 0
  for (const [, group] of byKey) {
    if (group.length < 2) continue
    const sorted = [...group].sort(
      (a, b) => b._count.appointments - a._count.appointments || a.id - b.id,
    )
    const keep = sorted[0]!
    for (const dup of sorted.slice(1)) {
      console.log(
        JSON.stringify({
          action: 'deactivate',
          keepId: keep.id,
          keepName: keep.name,
          dupId: dup.id,
          dupName: dup.name,
          appts: dup._count.appointments,
        }),
      )
      if (apply && dup.isActive) {
        await prisma.appointmentCategory.update({
          where: { id: dup.id },
          data: { isActive: false },
        })
        deactivated++
      }
    }
  }

  const active = await prisma.appointmentCategory.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  })
  const used = new Set<string>()
  let recolored = 0
  for (let i = 0; i < active.length; i++) {
    const c = active[i]!
    const color = PALETTE[i % PALETTE.length]!
    if (c.color.toLowerCase() === color.toLowerCase() && !used.has(color.toLowerCase())) {
      used.add(color.toLowerCase())
      continue
    }
    if (used.has(color.toLowerCase())) {
      // skip — palette unique by index
    }
    console.log(JSON.stringify({ action: 'recolor', id: c.id, name: c.name, from: c.color, to: color }))
    if (apply) {
      await prisma.appointmentCategory.update({
        where: { id: c.id },
        data: { color },
      })
      recolored++
    }
    used.add(color.toLowerCase())
  }

  console.log({ apply, deactivated, recolored, active: active.length })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
