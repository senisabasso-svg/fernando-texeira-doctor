'use server'

import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { normalizeUyPhone } from '@/lib/phone'
import { normalizeKey } from '@/lib/normalize-text'

export type DuplicateGroup = {
  key: string
  reason: 'phone' | 'name'
  patients: Array<{
    id: number
    firstName: string
    lastName: string
    phone: string | null
    documentId: string | null
  }>
}

/** Lista grupos sospechosos de duplicados (teléfono normalizado o nombre). */
export async function listPatientDuplicateGroupsAction(): Promise<DuplicateGroup[]> {
  await requireRole('ADMIN')
  const rows = await prisma.patient.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      documentId: true,
    },
    take: 12000,
  })

  const byPhone = new Map<string, typeof rows>()
  const byName = new Map<string, typeof rows>()

  for (const r of rows) {
    const phone = normalizeUyPhone(r.phone)
    if (phone && phone.length >= 8) {
      const list = byPhone.get(phone) ?? []
      list.push(r)
      byPhone.set(phone, list)
    }
    const nameKey = normalizeKey(`${r.lastName}|${r.firstName}`)
    if (nameKey && !nameKey.includes('—') && nameKey !== 'paciente') {
      const list = byName.get(nameKey) ?? []
      list.push(r)
      byName.set(nameKey, list)
    }
  }

  const groups: DuplicateGroup[] = []
  for (const [key, patients] of byPhone) {
    if (patients.length < 2) continue
    groups.push({ key: `phone:${key}`, reason: 'phone', patients })
  }
  for (const [key, patients] of byName) {
    if (patients.length < 2) continue
    // Evitar duplicar si ya están en un grupo de teléfono
    const ids = new Set(patients.map((p) => p.id))
    const already = groups.some(
      (g) => g.reason === 'phone' && g.patients.every((p) => ids.has(p.id)) && g.patients.length === patients.length,
    )
    if (already) continue
    groups.push({ key: `name:${key}`, reason: 'name', patients })
  }

  return groups.slice(0, 200)
}
