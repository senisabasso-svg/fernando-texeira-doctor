'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { mapCsvToPatientRows, type PatientImportRow } from '@/lib/patient-import'

const MAX_ROWS = 10000

const rowSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  documentId: z.string().trim().max(40).optional().or(z.literal('')),
  birthDate: z.string().trim().max(32).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  phoneLandline: z.string().trim().max(40).optional().or(z.literal('')),
  email: z.string().trim().max(200).optional().or(z.literal('')),
  address: z.string().trim().max(200).optional().or(z.literal('')),
  occupation: z.string().trim().max(120).optional().or(z.literal('')),
  consultReason: z.string().trim().max(2000).optional().or(z.literal('')),
  referralSource: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z.string().trim().max(5000).optional().or(z.literal('')),
  imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  doctorEmail: z.string().trim().max(200).optional().or(z.literal('')),
})

function emptyToNull(v?: string) {
  const t = v?.trim()
  return t ? t : null
}

function parseBirthDate(value?: string) {
  const t = value?.trim()
  if (!t) return null
  // Acepta YYYY-MM-DD o DD/MM/YYYY
  let iso = t
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) {
    iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error(`Fecha de nacimiento inválida: ${t}`)
  }
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) throw new Error(`Fecha de nacimiento inválida: ${t}`)
  return d
}

export type BulkImportResult = {
  created: number
  updated: number
  skipped: number
  failed: Array<{ row: number; error: string }>
  parseWarnings: string[]
}

export async function bulkImportPatients(input: {
  csvText: string
  onDuplicate: 'skip' | 'update'
  defaultDoctorId?: string
}): Promise<BulkImportResult> {
  const session = await requireRole('ADMIN')
  const { rows, errors: parseWarnings } = mapCsvToPatientRows(input.csvText)

  if (!rows.length) {
    return {
      created: 0,
      updated: 0,
      skipped: 0,
      failed: parseWarnings.length
        ? []
        : [{ row: 0, error: 'No hay filas de pacientes para importar.' }],
      parseWarnings,
    }
  }

  if (rows.length > MAX_ROWS) {
    return {
      created: 0,
      updated: 0,
      skipped: 0,
      failed: [{ row: 0, error: `Máximo ${MAX_ROWS} pacientes por importación.` }],
      parseWarnings,
    }
  }

  const doctors = await prisma.user.findMany({
    where: { role: 'DOCTOR', isActive: true, deletedAt: null },
    select: { id: true, email: true },
  })
  const doctorByEmail = new Map(doctors.map((d) => [d.email.toLowerCase(), d.id]))

  let defaultDoctorId = input.defaultDoctorId?.trim() || ''
  if (defaultDoctorId && !doctors.some((d) => d.id === defaultDoctorId)) {
    throw new Error('El doctor por defecto no es válido.')
  }
  if (!defaultDoctorId) {
    defaultDoctorId = doctors[0]?.id ?? ''
  }
  if (!defaultDoctorId) {
    throw new Error('No hay doctores activos para asignar pacientes.')
  }

  let created = 0
  let updated = 0
  let skipped = 0
  const failed: Array<{ row: number; error: string }> = []

  for (let i = 0; i < rows.length; i++) {
    const lineNo = i + 2 // + header
    const raw = rows[i]!
    try {
      await importOneRow({
        raw,
        lineNo,
        onDuplicate: input.onDuplicate,
        defaultDoctorId,
        doctorByEmail,
        actorId: session.user.id,
        counters: { created: () => created++, updated: () => updated++, skipped: () => skipped++ },
      })
    } catch (err) {
      failed.push({
        row: lineNo,
        error: err instanceof Error ? err.message : 'Error desconocido',
      })
    }
  }

  revalidatePath('/pacientes')
  revalidatePath('/')
  return { created, updated, skipped, failed, parseWarnings }
}

async function importOneRow(opts: {
  raw: PatientImportRow
  lineNo: number
  onDuplicate: 'skip' | 'update'
  defaultDoctorId: string
  doctorByEmail: Map<string, string>
  actorId: string
  counters: { created: () => void; updated: () => void; skipped: () => void }
}) {
  const parsed = rowSchema.safeParse(opts.raw)
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Fila inválida')
  }
  const data = parsed.data

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    throw new Error('Email inválido')
  }
  if (data.imageUrl && !/^https?:\/\//i.test(data.imageUrl)) {
    throw new Error('fotoUrl debe ser http(s)://…')
  }

  let doctorId = opts.defaultDoctorId
  if (data.doctorEmail) {
    const found = opts.doctorByEmail.get(data.doctorEmail.toLowerCase())
    if (!found) throw new Error(`Doctor no encontrado: ${data.doctorEmail}`)
    doctorId = found
  }

  const documentId = emptyToNull(data.documentId)
  const birthDate = parseBirthDate(data.birthDate)

  const payload = {
    firstName: data.firstName,
    lastName: data.lastName,
    documentId,
    birthDate,
    phone: emptyToNull(data.phone),
    phoneLandline: emptyToNull(data.phoneLandline),
    email: emptyToNull(data.email),
    address: emptyToNull(data.address),
    occupation: emptyToNull(data.occupation),
    consultReason: emptyToNull(data.consultReason),
    referralSource: emptyToNull(data.referralSource),
    notes: emptyToNull(data.notes),
    imageUrl: emptyToNull(data.imageUrl),
    doctorId,
    updatedById: opts.actorId,
  }

  if (documentId) {
    const existing = await prisma.patient.findFirst({
      where: { documentId, deletedAt: null },
      select: { id: true },
    })
    if (existing) {
      if (opts.onDuplicate === 'skip') {
        opts.counters.skipped()
        return
      }
      await prisma.patient.update({
        where: { id: existing.id },
        data: payload,
      })
      await prisma.auditLog.create({
        data: {
          userId: opts.actorId,
          action: 'UPDATE',
          entity: 'Patient',
          entityId: String(existing.id),
          changes: { source: 'bulk-import', documentId },
        },
      })
      opts.counters.updated()
      return
    }
  }

  const created = await prisma.patient.create({
    data: {
      ...payload,
      createdById: opts.actorId,
    },
  })
  await prisma.auditLog.create({
    data: {
      userId: opts.actorId,
      action: 'CREATE',
      entity: 'Patient',
      entityId: String(created.id),
      changes: {
        source: 'bulk-import',
        firstName: created.firstName,
        lastName: created.lastName,
      },
    },
  })
  opts.counters.created()
}
