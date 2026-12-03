import { AppointmentStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeUyPhone, phoneSearchVariants } from '@/lib/phone'

export type IncomingImage = {
  mimeType: string
  base64: string
}

async function findPatientIdByPhone(phone: string): Promise<number | null> {
  const variants = phoneSearchVariants(phone)
  if (!variants.length) return null
  const or = variants.flatMap((v) => [
    { phone: { contains: v } },
    { phoneLandline: { contains: v } },
  ])
  const row = await prisma.patient.findFirst({
    where: { deletedAt: null, OR: or },
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  })
  return row?.id ?? null
}

/**
 * Guarda una foto de WhatsApp en la DB (Bytes).
 * Vincula paciente por teléfono si existe, y el próximo turno futuro si hay.
 */
export async function saveWhatsAppPatientMedia(input: {
  fromPhone: string
  image: IncomingImage
  caption?: string
  waMessageId?: string
  sessionId?: string
}) {
  const phone = normalizeUyPhone(input.fromPhone) || input.fromPhone
  if (input.waMessageId) {
    const existing = await prisma.patientMedia.findFirst({
      where: { waMessageId: input.waMessageId },
      select: {
        id: true,
        patientId: true,
        appointmentId: true,
        byteSize: true,
        mimeType: true,
        createdAt: true,
      },
    })
    if (existing) {
      console.log(`[patient-media] skip duplicate waMessageId=${input.waMessageId} id=${existing.id}`)
      return existing
    }
  }

  const buffer = Buffer.from(input.image.base64, 'base64')
  if (!buffer.byteLength) {
    throw new Error('Imagen vacía')
  }

  const patientId = await findPatientIdByPhone(phone)

  let appointmentId: number | null = null
  if (patientId) {
    const upcoming = await prisma.appointment.findFirst({
      where: {
        patientId,
        deletedAt: null,
        status: { not: AppointmentStatus.CANCELLED },
        startsAt: { gte: new Date(Date.now() - 60_000) },
      },
      orderBy: { startsAt: 'asc' },
      select: { id: true },
    })
    appointmentId = upcoming?.id ?? null
  }

  const row = await prisma.patientMedia.create({
    data: {
      patientId,
      appointmentId,
      phone,
      mimeType: input.image.mimeType || 'image/jpeg',
      data: buffer,
      byteSize: buffer.byteLength,
      caption: input.caption?.trim() || null,
      source: 'whatsapp',
      waMessageId: input.waMessageId || null,
      sessionId: input.sessionId || null,
    },
    select: {
      id: true,
      patientId: true,
      appointmentId: true,
      byteSize: true,
      mimeType: true,
      createdAt: true,
    },
  })

  console.log(
    `[patient-media] saved id=${row.id} patientId=${row.patientId ?? 'null'} appointmentId=${row.appointmentId ?? 'null'} bytes=${row.byteSize}`,
  )

  return row
}

/** Cuando se crea/encuentra un paciente, asocia fotos huérfanas del mismo teléfono. */
export async function linkOrphanMediaToPatient(patientId: number, phoneRaw?: string | null) {
  const phone = normalizeUyPhone(phoneRaw)
  if (!phone) return { linked: 0 }

  const variants = Array.from(
    new Set([phone, phone.replace(/^0/, ''), `598${phone.replace(/^0/, '')}`, phoneRaw?.trim()].filter(Boolean)),
  ) as string[]

  const result = await prisma.patientMedia.updateMany({
    where: {
      patientId: null,
      OR: variants.map((v) => ({ phone: { contains: v } })),
    },
    data: { patientId },
  })

  return { linked: result.count }
}

export type PatientMediaListItem = {
  id: string
  mimeType: string
  byteSize: number
  caption: string | null
  source: string
  phone: string | null
  appointmentId: number | null
  createdAt: Date
}

export async function listPatientMedia(patientId: number): Promise<PatientMediaListItem[]> {
  return prisma.patientMedia.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      mimeType: true,
      byteSize: true,
      caption: true,
      source: true,
      phone: true,
      appointmentId: true,
      createdAt: true,
    },
  })
}

export async function getPatientMediaBinary(id: string) {
  return prisma.patientMedia.findUnique({
    where: { id },
    select: {
      id: true,
      mimeType: true,
      data: true,
      byteSize: true,
      patientId: true,
      caption: true,
    },
  })
}

export async function listAppointmentMedia(appointmentId: number) {
  return prisma.patientMedia.findMany({
    where: { appointmentId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      mimeType: true,
      byteSize: true,
      caption: true,
      source: true,
      createdAt: true,
    },
  })
}
