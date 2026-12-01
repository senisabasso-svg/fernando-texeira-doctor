'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requirePathAccess } from '@/lib/auth-guards'

const expenseSchema = z.object({
  categoryId: z.number().int().positive(),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  amount: z.number().positive().max(1_000_000),
  incurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  isActive: z.boolean(),
})

export async function createExpense(input: z.infer<typeof expenseSchema>) {
  const session = await requirePathAccess('/gastos')
  const data = expenseSchema.parse(input)
  const created = await prisma.expense.create({
    data: {
      categoryId: data.categoryId,
      description: data.description?.trim() || null,
      amount: new Prisma.Decimal(data.amount),
      incurredAt: new Date(`${data.incurredAt}T12:00:00`),
    },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'Expense',
      entityId: String(created.id),
      changes: data,
    },
  })
  revalidatePath('/gastos')
  revalidatePath('/informes/financiero')
  revalidatePath('/')
}

export async function updateExpense(id: number, input: z.infer<typeof expenseSchema>) {
  const session = await requirePathAccess('/gastos')
  const data = expenseSchema.parse(input)
  await prisma.expense.update({
    where: { id },
    data: {
      categoryId: data.categoryId,
      description: data.description?.trim() || null,
      amount: new Prisma.Decimal(data.amount),
      incurredAt: new Date(`${data.incurredAt}T12:00:00`),
    },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'Expense',
      entityId: String(id),
      changes: data,
    },
  })
  revalidatePath('/gastos')
  revalidatePath('/informes/financiero')
}

export async function softDeleteExpense(id: number) {
  const session = await requirePathAccess('/gastos')
  await prisma.expense.update({
    where: { id },
    data: { deletedAt: new Date() },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'SOFT_DELETE',
      entity: 'Expense',
      entityId: String(id),
    },
  })
  revalidatePath('/gastos')
  revalidatePath('/informes/financiero')
}

export async function createExpenseCategory(input: z.infer<typeof categorySchema>) {
  const session = await requirePathAccess('/gastos/categorias')
  const data = categorySchema.parse(input)
  const exists = await prisma.expenseCategory.findUnique({ where: { name: data.name } })
  if (exists) throw new Error('Ya existe una categoría con ese nombre.')
  const created = await prisma.expenseCategory.create({ data })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'CREATE',
      entity: 'ExpenseCategory',
      entityId: String(created.id),
      changes: data,
    },
  })
  revalidatePath('/gastos/categorias')
  revalidatePath('/gastos')
}

export async function updateExpenseCategory(
  id: number,
  input: z.infer<typeof categorySchema>,
) {
  const session = await requirePathAccess('/gastos/categorias')
  const data = categorySchema.parse(input)
  const other = await prisma.expenseCategory.findFirst({
    where: { name: data.name, NOT: { id } },
  })
  if (other) throw new Error('Ya existe una categoría con ese nombre.')
  await prisma.expenseCategory.update({ where: { id }, data })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'ExpenseCategory',
      entityId: String(id),
      changes: data,
    },
  })
  revalidatePath('/gastos/categorias')
  revalidatePath('/gastos')
}

export async function deactivateExpenseCategory(id: number) {
  const session = await requirePathAccess('/gastos/categorias')
  await prisma.expenseCategory.update({
    where: { id },
    data: { isActive: false },
  })
  await prisma.auditLog.create({
    data: {
      userId: session.user.id,
      action: 'UPDATE',
      entity: 'ExpenseCategory',
      entityId: String(id),
      changes: { isActive: false },
    },
  })
  revalidatePath('/gastos/categorias')
}
