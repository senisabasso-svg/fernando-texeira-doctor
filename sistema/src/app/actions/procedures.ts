'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requirePathAccess, requireRole } from '@/lib/auth-guards'
import { namesMatchNormalized } from '@/lib/normalize-text'

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  price: z.number().min(0).max(1_000_000),
  isActive: z.boolean(),
})

async function assertUniqueProcedureName(name: string, excludeId?: number) {
  const rows = await prisma.procedure.findMany({
    where: excludeId ? { NOT: { id: excludeId } } : undefined,
    select: { id: true, name: true },
  })
  const clash = rows.find((r) => namesMatchNormalized(r.name, name))
  if (clash) throw new Error(`Ya existe un procedimiento equivalente: «${clash.name}».`)
}

function assertActivePrice(data: z.infer<typeof schema>) {
  if (data.isActive && data.price <= 0) {
    throw new Error('Un procedimiento activo no puede tener precio $0.')
  }
}

export async function createProcedure(input: z.infer<typeof schema>) {
  const session = await requirePathAccess('/procedimientos')
  await requireRole(['ADMIN', 'DOCTOR', 'ASSISTANT'])
  const data = schema.parse(input)
  assertActivePrice(data)
  await assertUniqueProcedureName(data.name)
  const created = await prisma.procedure.create({
    data: {
      name: data.name,
      description: data.description?.trim() || null,
      price: data.price,
      isActive: data.isActive,
    },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'Procedure',
      entityId: String(created.id),
      changes: data,
    },
  })
  revalidatePath('/procedimientos')
  return created.id
}

export async function updateProcedure(id: number, input: z.infer<typeof schema>) {
  const session = await requirePathAccess('/procedimientos')
  await requireRole(['ADMIN', 'DOCTOR', 'ASSISTANT'])
  const data = schema.parse(input)
  assertActivePrice(data)
  await assertUniqueProcedureName(data.name, id)
  await prisma.procedure.update({
    where: { id },
    data: {
      name: data.name,
      description: data.description?.trim() || null,
      price: data.price,
      isActive: data.isActive,
    },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Procedure',
      entityId: String(id),
      changes: data,
    },
  })
  revalidatePath('/procedimientos')
}

export async function deactivateProcedure(id: number) {
  const session = await requirePathAccess('/procedimientos')
  await requireRole(['ADMIN', 'DOCTOR', 'ASSISTANT'])
  await prisma.procedure.update({
    where: { id },
    data: { isActive: false },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Procedure',
      entityId: String(id),
      changes: { isActive: false },
    },
  })
  revalidatePath('/procedimientos')
}

export async function searchProcedures(q: string) {
  await requirePathAccess('/pagos')
  const term = q.trim()
  return prisma.procedure.findMany({
    where: {
      isActive: true,
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { description: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { name: 'asc' },
    take: 15,
  })
}
