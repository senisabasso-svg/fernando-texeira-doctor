'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requirePathAccess, requireSession } from '@/lib/auth-guards'
import { normalizeUyPhone } from '@/lib/phone'
import { assertValidUyDocument, normalizeUyDocument } from '@/lib/uy-document'

const PLACEHOLDER_LAST = new Set(['—', '-', 'n/a', 'na', 'sin apellido', 'apellido'])

const patientSchema = z.object({
  firstName: z.string().trim().min(1, 'El nombre es obligatorio.').max(80),
  lastName: z
    .string()
    .trim()
    .min(1, 'El apellido es obligatorio.')
    .max(80)
    .refine((v) => !PLACEHOLDER_LAST.has(v.toLowerCase()), 'El apellido es obligatorio.'),
  documentId: z.string().trim().max(40).optional().or(z.literal('')),
  birthDate: z.string().optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  phoneLandline: z.string().trim().max(40).optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email inválido.'),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  doctorId: z.string().min(1, 'El doctor asignado es obligatorio.'),
  occupation: z.string().trim().max(120).optional().or(z.literal('')),
  consultReason: z.string().trim().max(2000).optional().or(z.literal('')),
  referralSource: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z.string().trim().max(5000).optional().or(z.literal('')),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || /^https?:\/\//i.test(v), 'URL de foto inválida.'),
})

function emptyToNull(v?: string) {
  const t = v?.trim()
  return t ? t : null
}

function parseBirthDate(value?: string) {
  const t = value?.trim()
  if (!t) return null
  const d = new Date(`${t}T12:00:00`)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha de nacimiento inválida.')
  return d
}

async function assertDoctor(doctorId: string) {
  const doctor = await prisma.user.findFirst({
    where: {
      id: doctorId,
      role: 'DOCTOR',
      isActive: true,
      deletedAt: null,
    },
    select: { id: true },
  })
  if (!doctor) throw new Error('Seleccioná un doctor activo.')
}

async function assertUniqueDocument(documentId: string | null, excludeId?: number) {
  if (!documentId) return
  const other = await prisma.patient.findFirst({
    where: {
      documentId,
      deletedAt: null,
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true },
  })
  if (other) throw new Error('Ya existe un paciente con esa cédula.')
}

export async function createPatient(input: z.infer<typeof patientSchema>) {
  const session = await requirePathAccess('/pacientes/nuevo')
  const data = patientSchema.parse(input)
  const documentId = normalizeUyDocument(data.documentId)
  assertValidUyDocument(documentId)

  await assertDoctor(data.doctorId)
  await assertUniqueDocument(documentId)

  const patient = await prisma.patient.create({
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      documentId,
      birthDate: parseBirthDate(data.birthDate),
      phone: normalizeUyPhone(data.phone) ?? emptyToNull(data.phone),
      phoneLandline: emptyToNull(data.phoneLandline),
      email: emptyToNull(data.email),
      address: emptyToNull(data.address),
      doctorId: data.doctorId,
      occupation: emptyToNull(data.occupation),
      consultReason: emptyToNull(data.consultReason),
      referralSource: emptyToNull(data.referralSource),
      notes: emptyToNull(data.notes),
      imageUrl: emptyToNull(data.imageUrl),
      createdById: session.user.id,
      updatedById: session.user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'Patient',
      entityId: String(patient.id),
      changes: { firstName: patient.firstName, lastName: patient.lastName },
    },
  })

  revalidatePath('/pacientes')
  return { id: patient.id }
}

export async function updatePatient(
  id: number,
  input: z.infer<typeof patientSchema>,
) {
  const session = await requirePathAccess(`/pacientes/${id}`)
  const data = patientSchema.parse(input)
  const documentId = normalizeUyDocument(data.documentId)
  assertValidUyDocument(documentId)

  const existing = await prisma.patient.findFirst({
    where: { id, deletedAt: null },
    select: { id: true },
  })
  if (!existing) throw new Error('Paciente no encontrado.')

  await assertDoctor(data.doctorId)
  await assertUniqueDocument(documentId, id)

  await prisma.patient.update({
    where: { id },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      documentId,
      birthDate: parseBirthDate(data.birthDate),
      phone: normalizeUyPhone(data.phone) ?? emptyToNull(data.phone),
      phoneLandline: emptyToNull(data.phoneLandline),
      email: emptyToNull(data.email),
      address: emptyToNull(data.address),
      doctorId: data.doctorId,
      occupation: emptyToNull(data.occupation),
      consultReason: emptyToNull(data.consultReason),
      referralSource: emptyToNull(data.referralSource),
      notes: emptyToNull(data.notes),
      imageUrl: emptyToNull(data.imageUrl),
      updatedById: session.user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Patient',
      entityId: String(id),
      changes: { firstName: data.firstName, lastName: data.lastName },
    },
  })

  revalidatePath('/pacientes')
  revalidatePath(`/pacientes/${id}`)
  revalidatePath(`/pacientes/${id}/turnos`)
  revalidatePath(`/pacientes/${id}/pagos`)
  revalidatePath(`/pacientes/${id}/editar`)
}

export async function softDeletePatient(id: number) {
  const session = await requireSession()
  await requirePathAccess(`/pacientes/${id}`)

  const existing = await prisma.patient.findFirst({
    where: { id, deletedAt: null },
    select: { id: true, firstName: true, lastName: true },
  })
  if (!existing) throw new Error('Paciente no encontrado.')

  await prisma.patient.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      updatedById: session.user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'SOFT_DELETE',
      entity: 'Patient',
      entityId: String(id),
      changes: { firstName: existing.firstName, lastName: existing.lastName },
    },
  })

  revalidatePath('/pacientes')
}

export async function searchPatients(q: string) {
  await requirePathAccess('/pacientes')
  const term = q.trim()
  if (term.length < 1) return []

  const where = buildSearchWhere(term)
  return prisma.patient.findMany({
    where: { deletedAt: null, ...where },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      documentId: true,
      phone: true,
      doctorId: true,
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    take: 12,
  })
}

function buildSearchWhere(term: string) {
  const or: Array<Record<string, unknown>> = [
    { firstName: { contains: term, mode: 'insensitive' } },
    { lastName: { contains: term, mode: 'insensitive' } },
    { documentId: { contains: term, mode: 'insensitive' } },
    { phone: { contains: term, mode: 'insensitive' } },
  ]
  const asId = Number(term)
  if (Number.isInteger(asId) && asId > 0) or.push({ id: asId })
  return { OR: or }
}
