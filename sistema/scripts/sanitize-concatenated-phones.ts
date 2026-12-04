/**
 * BUG-05/34 — Sanea phone concatenados → phone + phoneLandline.
 *
 *   npx tsx scripts/sanitize-concatenated-phones.ts
 *   npx tsx scripts/sanitize-concatenated-phones.ts --apply
 */
import { PrismaClient } from '@prisma/client'
import { splitConcatenatedPhone } from '../src/lib/phone-sanitize'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  console.log(apply ? 'MODE: APPLY' : 'MODE: DRY-RUN')

  const rows = await prisma.patient.findMany({
    where: { deletedAt: null },
    select: { id: true, phone: true, phoneLandline: true },
  })

  let candidates = 0
  let updated = 0

  for (const row of rows) {
    const digits = (row.phone || '').replace(/\D/g, '')
    if (digits.length <= 11) continue

    const split = splitConcatenatedPhone(row.phone)
    if (!split.changed && !split.phoneLandline) continue
    candidates++

    const nextLandline = row.phoneLandline?.trim() || split.phoneLandline
    console.log(
      JSON.stringify({
        id: row.id,
        from: row.phone,
        toPhone: split.phone,
        toLandline: nextLandline,
      }),
    )

    if (apply) {
      await prisma.patient.update({
        where: { id: row.id },
        data: {
          phone: split.phone,
          phoneLandline: nextLandline,
        },
      })
      updated++
    }
  }

  console.log({ candidates, updated, apply })
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
