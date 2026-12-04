/**
 * Parte 0.3 — Soft-delete de fichas QA de la auditoría (BUG sangrado).
 *
 * Objetivos fijos (ids + apellido + teléfonos de prueba):
 *   17445  Prueba Auditoria, Ana     090000000
 *   17446  Prueba Auditoria, Marcos  090000001
 *   17447  Prueba Auditoria, Sofia   090000002
 *
 * Uso (desde sistema/):
 *   npx tsx scripts/soft-delete-audit-qa-patients.ts           # dry-run (default)
 *   npx tsx scripts/soft-delete-audit-qa-patients.ts --apply   # aplica deletedAt
 *
 * Requiere DATABASE_URL (p. ej. .env de Railway / prod). No hace hard-delete.
 * Solo actualiza filas que coinciden exactamente con id + lastName + phone esperado.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const TARGETS = [
  { id: 17445, firstName: 'Ana', lastName: 'Prueba Auditoria', phone: '090000000' },
  { id: 17446, firstName: 'Marcos', lastName: 'Prueba Auditoria', phone: '090000001' },
  { id: 17447, firstName: 'Sofia', lastName: 'Prueba Auditoria', phone: '090000002' },
] as const

function digits(phone: string | null | undefined): string {
  return (phone || '').replace(/\D/g, '')
}

function phoneMatches(actual: string | null | undefined, expected: string): boolean {
  const a = digits(actual)
  const e = digits(expected)
  if (!a || !e) return false
  return a === e || a.endsWith(e) || e.endsWith(a)
}

async function main() {
  const apply = process.argv.includes('--apply')
  const now = new Date()

  console.log(apply ? 'MODE: APPLY (soft-delete)' : 'MODE: DRY-RUN (no writes)')
  console.log('targets:', TARGETS.map((t) => t.id).join(', '))

  const results: Array<Record<string, unknown>> = []

  for (const t of TARGETS) {
    const row = await prisma.patient.findUnique({
      where: { id: t.id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        deletedAt: true,
      },
    })

    if (!row) {
      results.push({ id: t.id, status: 'NOT_FOUND' })
      continue
    }

    if (row.deletedAt) {
      results.push({
        id: t.id,
        status: 'ALREADY_DELETED',
        deletedAt: row.deletedAt.toISOString(),
        name: `${row.lastName}, ${row.firstName}`,
        phone: row.phone,
      })
      continue
    }

    const nameOk =
      row.lastName.trim().toLowerCase() === t.lastName.toLowerCase() &&
      row.firstName.trim().toLowerCase() === t.firstName.toLowerCase()
    const phoneOk = phoneMatches(row.phone, t.phone)

    if (!nameOk || !phoneOk) {
      results.push({
        id: t.id,
        status: 'MISMATCH_SKIPPED',
        expected: { firstName: t.firstName, lastName: t.lastName, phone: t.phone },
        actual: { firstName: row.firstName, lastName: row.lastName, phone: row.phone },
      })
      continue
    }

    if (apply) {
      await prisma.patient.update({
        where: { id: t.id },
        data: { deletedAt: now },
      })
      results.push({
        id: t.id,
        status: 'SOFT_DELETED',
        deletedAt: now.toISOString(),
        name: `${row.lastName}, ${row.firstName}`,
        phone: row.phone,
      })
    } else {
      results.push({
        id: t.id,
        status: 'WOULD_SOFT_DELETE',
        name: `${row.lastName}, ${row.firstName}`,
        phone: row.phone,
      })
    }
  }

  for (const r of results) {
    console.log(JSON.stringify(r))
  }

  const skipped = results.filter((r) => r.status === 'MISMATCH_SKIPPED')
  if (skipped.length) {
    console.error('ABORT hint: one or more rows did not match expected QA identity; nothing unsafe was written for those ids.')
    process.exitCode = 2
  }
}

main()
  .catch((e) => {
    console.error('FAIL', e instanceof Error ? e.message : e)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
