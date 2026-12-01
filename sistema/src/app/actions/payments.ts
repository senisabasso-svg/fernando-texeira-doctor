'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { DiscountType, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requirePathAccess, requireRole, requireSession } from '@/lib/auth-guards'
import { calcLineTotal, calcPaymentTotals } from '@/lib/billing'

const lineSchema = z.object({
  procedureId: z.number().int().positive().nullable().optional(),
  description: z.string().trim().min(1).max(200),
  quantity: z.number().int().positive().max(999),
  unitPrice: z.number().min(0).max(1_000_000),
})

const paymentSchema = z.object({
  patientId: z.number().int().positive(),
  doctorId: z.string().min(1),
  issuedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  discountType: z.enum(['PERCENTAGE', 'AMOUNT']).nullable().optional(),
  discountValue: z.number().min(0).max(1_000_000).optional(),
  amountReceived: z.number().min(0).max(1_000_000),
  notes: z.string().trim().max(2000).optional().or(z.literal('')),
  lines: z.array(lineSchema).min(1, 'Agregá al menos una línea.'),
  clientTotals: z
    .object({
      subtotal: z.number(),
      total: z.number(),
      amountReceived: z.number(),
    })
    .optional(),
})

function revalidatePayments(patientId?: number) {
  revalidatePath('/pagos')
  revalidatePath('/deudores')
  revalidatePath('/')
  if (patientId) {
    revalidatePath(`/pacientes/${patientId}`)
    revalidatePath(`/pacientes/${patientId}/pagos`)
  }
}

export async function createPayment(input: z.infer<typeof paymentSchema>) {
  const session = await requirePathAccess('/pagos/nuevo')
  const data = paymentSchema.parse(input)

  const patient = await prisma.patient.findFirst({
    where: { id: data.patientId, deletedAt: null },
    select: { id: true },
  })
  if (!patient) throw new Error('Paciente no encontrado.')

  const doctor = await prisma.user.findFirst({
    where: { id: data.doctorId, role: 'DOCTOR', deletedAt: null },
    select: { id: true },
  })
  if (!doctor) throw new Error('Doctor no válido.')

  const serverTotals = calcPaymentTotals({
    lines: data.lines,
    discountType: (data.discountType as DiscountType | null) ?? null,
    discountValue: data.discountValue ?? 0,
    amountReceived: data.amountReceived,
  })

  if (data.clientTotals) {
    const drift =
      Math.abs(data.clientTotals.subtotal - serverTotals.subtotal) > 0.009 ||
      Math.abs(data.clientTotals.total - serverTotals.total) > 0.009
    if (drift) {
      // gana el servidor; no se aborta
    }
  }

  const issuedAt = data.issuedAt
    ? new Date(`${data.issuedAt}T12:00:00`)
    : new Date()

  const payment = await prisma.payment.create({
    data: {
      patientId: data.patientId,
      doctorId: data.doctorId,
      issuedAt,
      subtotal: new Prisma.Decimal(serverTotals.subtotal),
      discountType: data.discountType ?? null,
      discountValue: new Prisma.Decimal(data.discountValue ?? 0),
      total: new Prisma.Decimal(serverTotals.total),
      amountReceived: new Prisma.Decimal(serverTotals.amountReceived),
      notes: data.notes?.trim() || null,
      createdById: session.user.id,
      updatedById: session.user.id,
      items: {
        create: data.lines.map((line) => ({
          procedureId: line.procedureId ?? null,
          description: line.description,
          quantity: line.quantity,
          unitPrice: new Prisma.Decimal(line.unitPrice),
          lineTotal: new Prisma.Decimal(calcLineTotal(line.quantity, line.unitPrice)),
        })),
      },
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'Payment',
      entityId: String(payment.id),
      changes: {
        patientId: data.patientId,
        total: serverTotals.total,
        amountReceived: serverTotals.amountReceived,
      },
    },
  })

  revalidatePayments(data.patientId)
  return { id: payment.id, totals: serverTotals }
}

export async function registerAdditionalPayment(input: {
  paymentId: number
  amount: number
}) {
  const session = await requirePathAccess('/pagos')
  const amount = z.number().positive().max(1_000_000).parse(input.amount)
  const payment = await prisma.payment.findFirst({
    where: { id: input.paymentId, deletedAt: null },
  })
  if (!payment) throw new Error('Comprobante no encontrado.')

  const nextReceived = Number(payment.amountReceived) + amount
  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      amountReceived: new Prisma.Decimal(nextReceived),
      updatedById: session.user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Payment',
      entityId: String(payment.id),
      changes: { additionalPayment: amount, amountReceived: nextReceived },
    },
  })

  revalidatePayments(payment.patientId)
  revalidatePath(`/pagos/${payment.id}/comprobante`)
}

export async function voidPayment(id: number) {
  const session = await requireRole('ADMIN')
  const payment = await prisma.payment.findFirst({
    where: { id, deletedAt: null },
  })
  if (!payment) throw new Error('Comprobante no encontrado.')

  await prisma.payment.update({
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
      entity: 'Payment',
      entityId: String(id),
      changes: { patientId: payment.patientId, total: payment.total },
    },
  })

  revalidatePayments(payment.patientId)
}

export async function getPaymentForReceipt(id: number) {
  await requireSession()
  await requirePathAccess('/pagos')
  return prisma.payment.findFirst({
    where: { id, deletedAt: null },
    include: {
      patient: true,
      doctor: { select: { name: true, specialty: true, licenseId: true } },
      items: { orderBy: { id: 'asc' } },
    },
  })
}
