/**
 * BUG-05/34 — Sanea phone concatenados → phone + phoneLandline.
 *
 *   npx tsx scripts/sanitize-concatenated-phones.ts
 *   npx tsx scripts/sanitize-concatenated-phones.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { splitConcatenatedPhone } from '../src/lib/phone-sanitize'

const BATCH = 100

async function main() {
  const apply = process.argv.includes('--apply')
  console.log(apply ? 'MODE: APPLY' : 'MODE: DRY-RUN')

  let prisma = new PrismaClient()
  const rows = await prisma.patient.findMany({
    where: { deletedAt: null },
    select: { id: true, phone: true, phoneLandline: true },
  })

  const work: Array<{ id: number; phone: string | null; phoneLandline: string | null }> = []
  for (const row of rows) {
    const digits = (row.phone || '').replace(/\D/g, '')
    if (digits.length <= 11) continue
    const split = splitConcatenatedPhone(row.phone)
    if (!split.changed && !split.phoneLandline) continue
    const nextLandline = row.phoneLandline?.trim() || split.phoneLandline
    // Evitar basura tipo "0000"
    const land =
      nextLandline && nextLandline.replace(/\D/g, '').replace(/^0+$/, '')
        ? nextLandline
        : split.phoneLandline && split.phoneLandline.replace(/\D/g, '').replace(/^0+$/, '')
          ? split.phoneLandline
          : row.phoneLandline
    work.push({ id: row.id, phone: split.phone, phoneLandline: land })
  }

  console.log({ candidates: work.length })
  if (!apply) {
    for (const w of work.slice(0, 20)) console.log(JSON.stringify(w))
    if (work.length > 20) console.log(`… +${work.length - 20} más`)
    await prisma.$disconnect()
    return
  }

  let updated = 0
  for (let i = 0; i < work.length; i += BATCH) {
    const chunk = work.slice(i, i + BATCH)
    try {
      for (const w of chunk) {
        await prisma.patient.update({
          where: { id: w.id },
          data: { phone: w.phone, phoneLandline: w.phoneLandline },
        })
        updated++
      }
      console.log(`batch ${i / BATCH + 1}: +${chunk.length} (total ${updated}/${work.length})`)
    } catch (err) {
      console.error('batch failed, reconnecting…', err instanceof Error ? err.message : err)
      await prisma.$disconnect().catch(() => undefined)
      prisma = new PrismaClient()
      for (const w of chunk) {
        try {
          await prisma.patient.update({
            where: { id: w.id },
            data: { phone: w.phone, phoneLandline: w.phoneLandline },
          })
          updated++
        } catch (e2) {
          console.error('skip', w.id, e2 instanceof Error ? e2.message : e2)
        }
      }
    }
  }

  console.log({ candidates: work.length, updated, apply })
  await prisma.$disconnect()
}

main().catch(async (e) => {
  console.error(e)
  process.exitCode = 1
})
