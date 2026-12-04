import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { toNumber } from './money'

export const PATIENT_PAGE_SIZE = 25

export type PatientSort =
  | 'historia'
  | 'nombre'
  | 'cedula'
  | 'telefono'
  | 'doctor'
  | 'saldo'
  | 'ultimoTurno'

export type PatientListParams = {
  q?: string
  doctorId?: string
  withDebt?: boolean
  page?: number
  sort?: PatientSort
  dir?: 'asc' | 'desc'
}

export function buildPatientSearchWhere(q?: string): Prisma.PatientWhereInput | undefined {
  const term = q?.trim()
  if (!term) return undefined

  const or: Prisma.PatientWhereInput[] = [
    { firstName: { contains: term, mode: 'insensitive' } },
    { lastName: { contains: term, mode: 'insensitive' } },
    { documentId: { contains: term, mode: 'insensitive' } },
    { phone: { contains: term, mode: 'insensitive' } },
    { phoneLandline: { contains: term, mode: 'insensitive' } },
  ]

  const asId = Number(term)
  if (Number.isInteger(asId) && asId > 0) {
    or.push({ id: asId })
  }

  return { OR: or }
}

export async function getPatientBalances(patientIds: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>()
  if (patientIds.length === 0) return map

  const rows = await prisma.$queryRaw<Array<{ patientId: number; balance: unknown }>>`
    SELECT "patientId",
           COALESCE(SUM(total - "amountReceived"), 0) AS balance
    FROM "Payment"
    WHERE "deletedAt" IS NULL
      AND "patientId" IN (${Prisma.join(patientIds)})
    GROUP BY "patientId"
  `

  for (const row of rows) {
    map.set(Number(row.patientId), toNumber(row.balance as string | number))
  }
  return map
}

export async function getPatientIdsWithDebt(): Promise<number[]> {
  const rows = await prisma.$queryRaw<Array<{ patientId: number }>>`
    SELECT "patientId"
    FROM "Payment"
    WHERE "deletedAt" IS NULL
    GROUP BY "patientId"
    HAVING SUM(total - "amountReceived") > 0
  `
  return rows.map((r) => Number(r.patientId))
}

/** Última visita pasada (no cancelada). */
export async function getLastAppointmentDates(
  patientIds: number[],
): Promise<Map<number, Date>> {
  const map = new Map<number, Date>()
  if (patientIds.length === 0) return map
  const now = new Date()

  const rows = await prisma.appointment.groupBy({
    by: ['patientId'],
    where: {
      patientId: { in: patientIds },
      deletedAt: null,
      status: { notIn: ['CANCELLED'] },
      startsAt: { lt: now },
    },
    _max: { startsAt: true },
  })

  for (const row of rows) {
    if (row._max.startsAt) map.set(row.patientId, row._max.startsAt)
  }
  return map
}

/** Próximo turno futuro no cancelado. */
export async function getNextAppointmentDates(
  patientIds: number[],
): Promise<Map<number, Date>> {
  const map = new Map<number, Date>()
  if (patientIds.length === 0) return map
  const now = new Date()

  const rows = await prisma.appointment.groupBy({
    by: ['patientId'],
    where: {
      patientId: { in: patientIds },
      deletedAt: null,
      status: { notIn: ['CANCELLED'] },
      startsAt: { gte: now },
    },
    _min: { startsAt: true },
  })

  for (const row of rows) {
    if (row._min.startsAt) map.set(row.patientId, row._min.startsAt)
  }
  return map
}

export function patientFullName(patient: { firstName: string; lastName: string }) {
  return `${patient.lastName}, ${patient.firstName}`
}
