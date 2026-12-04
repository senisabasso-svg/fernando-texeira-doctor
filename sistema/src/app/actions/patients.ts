'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requirePathAccess, requireSession } from '@/lib/auth-guards'
import { digitsOnly, normalizeUyPhone } from '@/lib/phone'
import { assertValidUyDocument, normalizeUyDocument } from '@/lib/uy-document'
import { clinicTodayIso } from '@/lib/tz'

const PLACEHOLDER_LAST = new Set(['—', '-', 'n/a', 'na', 'sin apellido', 'apellido'])

const patientSchema = z.object({
  firstName: z.string().trim().min(1, 'El nombre es obligatorio.').max(80, 'El nombre no puede superar 80 caracteres.'),
  lastName: z
    .string()
    .trim()
    .min(1, 'El apellido es obligatorio.')
    .max(80, 'El apellido no puede superar 80 caracteres.')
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

export type PatientActionResult = { id: number } | { error: string }

function emptyToNull(v?: string) {
  const t = v?.trim()
  return t ? t : null
}

function actionError(err: unknown): { error: string } {
  if (err instanceof z.ZodError) {
    return { error: err.issues[0]?.message || 'Revisá los datos del formulario.' }
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    return { error: 'Ya existe un paciente con esa cédula.' }
  }
  if (err instanceof Error && err.message) {
    // Evitar filtrar stacks / errores crudos de Next
    if (/Server Components|digest|ECONN|prisma/i.test(err.message)) {
      return { error: 'No se pudo guardar. Revisá los datos e intentá de nuevo.' }
    }
    return { error: err.message }
  }
  return { error: 'No se pudo guardar. Revisá los datos e intentá de nuevo.' }
}

function parseBirthDate(value?: string) {
  const t = value?.trim()
  if (!t) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    throw new Error('Fecha de nacimiento inválida.')
  }
  if (t > clinicTodayIso()) {
    throw new Error('La fecha de nacimiento no puede ser futura.')
  }
  const d = new Date(`${t}T12:00:00`)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha de nacimiento inválida.')
  return d
}

/** TR-03: si escribieron algo, tiene que ser CI válida; no descartar en silencio. */
function resolveDocumentId(raw?: string) {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  const digits = digitsOnly(trimmed)
  if (!digits) {
    throw new Error('Cédula inválida: usá solo números (sin letras).')
  }
  const documentId = normalizeUyDocument(trimmed)
  if (!documentId) {
    throw new Error('Cédula inválida.')
  }
  assertValidUyDocument(documentId)
  return documentId
}

/** TR-03: celular vacío ok; basura → error (no guardar texto libre). */
function resolveMobilePhone(raw?: string) {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (/[a-zA-Z]/.test(trimmed)) {
    throw new Error('Celular inválido: usá solo números (ej. 099123456).')
  }
  const normalized = normalizeUyPhone(trimmed)
  if (!normalized || normalized.length < 8) {
    throw new Error('Celular inválido. Usá un número uruguayo (ej. 09xxxxxxx).')
  }
  return normalized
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

export async function createPatient(
  input: z.infer<typeof patientSchema>,
): Promise<PatientActionResult> {
  try {
    const session = await requirePathAccess('/pacientes/nuevo')
    const data = patientSchema.parse(input)
    const documentId = resolveDocumentId(data.documentId)
    const phone = resolveMobilePhone(data.phone)

    await assertDoctor(data.doctorId)
    await assertUniqueDocument(documentId)

    const patient = await prisma.patient.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        documentId,
        birthDate: parseBirthDate(data.birthDate),
        phone,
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
  } catch (err) {
    return actionError(err)
  }
}

export async function updatePatient(
  id: number,
  input: z.infer<typeof patientSchema>,
): Promise<PatientActionResult> {
  try {
    const session = await requirePathAccess(`/pacientes/${id}`)
    const data = patientSchema.parse(input)
    const documentId = resolveDocumentId(data.documentId)
    const phone = resolveMobilePhone(data.phone)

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
        phone,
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
    return { id }
  } catch (err) {
    return actionError(err)
  }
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
