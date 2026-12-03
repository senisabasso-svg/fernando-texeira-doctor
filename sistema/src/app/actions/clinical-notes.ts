'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requirePathAccess } from '@/lib/auth-guards'

const noteSchema = z.object({
  notedAt: z.string().trim().min(1, 'La fecha es obligatoria.'),
  description: z.string().trim().min(1, 'La descripción es obligatoria.').max(20000),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || /^https?:\/\//i.test(v), 'URL de imagen inválida.'),
})

function parseNotedAt(value: string) {
  const t = value.trim()
  // YYYY-MM-DD (input type=date) o DD/MM/YYYY
  let iso = t
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) {
    iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error('Fecha inválida.')
  }
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha inválida.')
  return d
}

export async function listClinicalNotes(patientId: number) {
  await requirePathAccess(`/pacientes/${patientId}`)
  return prisma.clinicalNote.findMany({
    where: { patientId, deletedAt: null },
    orderBy: [{ notedAt: 'desc' }, { id: 'desc' }],
    include: {
      createdBy: { select: { name: true } },
    },
  })
}

export async function createClinicalNote(
  patientId: number,
  input: z.infer<typeof noteSchema>,
) {
  const session = await requirePathAccess(`/pacientes/${patientId}`)
  const data = noteSchema.parse(input)

  const patient = await prisma.patient.findFirst({
    where: { id: patientId, deletedAt: null },
    select: { id: true },
  })
  if (!patient) throw new Error('Paciente no encontrado.')

  await prisma.clinicalNote.create({
    data: {
      patientId,
      notedAt: parseNotedAt(data.notedAt),
      description: data.description.trim(),
      imageUrl: data.imageUrl?.trim() || null,
      createdById: session.user.id,
      updatedById: session.user.id,
    },
  })

  revalidatePath(`/pacientes/${patientId}/historia`)
  revalidatePath(`/pacientes/${patientId}`)
}

export async function updateClinicalNote(
  patientId: number,
  noteId: number,
  input: z.infer<typeof noteSchema>,
) {
  const session = await requirePathAccess(`/pacientes/${patientId}`)
  const data = noteSchema.parse(input)

  const existing = await prisma.clinicalNote.findFirst({
    where: { id: noteId, patientId, deletedAt: null },
    select: { id: true },
  })
  if (!existing) throw new Error('Entrada no encontrada.')

  await prisma.clinicalNote.update({
    where: { id: noteId },
    data: {
      notedAt: parseNotedAt(data.notedAt),
      description: data.description.trim(),
      imageUrl: data.imageUrl?.trim() || null,
      updatedById: session.user.id,
    },
  })

  revalidatePath(`/pacientes/${patientId}/historia`)
}

export async function softDeleteClinicalNote(patientId: number, noteId: number) {
  const session = await requirePathAccess(`/pacientes/${patientId}`)

  const existing = await prisma.clinicalNote.findFirst({
    where: { id: noteId, patientId, deletedAt: null },
    select: { id: true },
  })
  if (!existing) throw new Error('Entrada no encontrada.')

  await prisma.clinicalNote.update({
    where: { id: noteId },
    data: {
      deletedAt: new Date(),
      updatedById: session.user.id,
    },
  })

  revalidatePath(`/pacientes/${patientId}/historia`)
}
