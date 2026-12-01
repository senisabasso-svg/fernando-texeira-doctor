import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { DateRangeFilter } from '@/components/date-range-filter'
import { ExpensesAdmin } from '@/components/expenses-admin'
import { MoneyDisplay } from '@/components/money-display'
import { EmptyState } from '@/components/empty-state'
import { prisma } from '@/lib/prisma'
import { toNumber } from '@/lib/money'
import type { Prisma } from '@prisma/client'

const PAGE_SIZE = 25

export default async function GastosPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string; categoryId?: string; page?: string }>
}) {
  await requirePathAccess('/gastos')
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const categoryId = params.categoryId ? Number(params.categoryId) : undefined
  const from = params.desde ? new Date(`${params.desde}T00:00:00`) : undefined
  const to = params.hasta ? new Date(`${params.hasta}T23:59:59`) : undefined

  const where: Prisma.ExpenseWhereInput = {
    deletedAt: null,
    ...(categoryId ? { categoryId } : {}),
    ...(from || to
      ? {
          incurredAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  }

  const [total, expenses, categories, aggregate] = await Promise.all([
    prisma.expense.count({ where }),
    prisma.expense.findMany({
      where,
      include: { category: { select: { name: true } } },
      orderBy: { incurredAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } }),
    prisma.expense.aggregate({ where, _sum: { amount: true } }),
  ])

  return (
    <div>
      <PageHeader
        title="Gastos"
        description="Egresos del consultorio con fecha elegible y total del período."
      />

      <div className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <DateRangeFilter
          from={params.desde}
          to={params.hasta}
          action="/gastos"
          preserve={{ categoryId: params.categoryId }}
        />
        <form method="get" action="/gastos" className="flex flex-wrap gap-2">
          {params.desde && <input type="hidden" name="desde" value={params.desde} />}
          {params.hasta && <input type="hidden" name="hasta" value={params.hasta} />}
          <select
            name="categoryId"
            defaultValue={params.categoryId ?? ''}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border px-3 py-2 text-sm font-medium">
            Filtrar
          </button>
        </form>
      </div>

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Total del período
        </p>
        <p className="mt-1 text-2xl">
          <MoneyDisplay value={toNumber(aggregate._sum.amount)} />
        </p>
      </div>

      {expenses.length === 0 ? (
        <div className="mb-4">
          <EmptyState
            title="Sin gastos"
            description="No hay gastos con esos filtros. Podés cargar uno nuevo abajo."
          />
        </div>
      ) : null}
      <ExpensesAdmin expenses={expenses} categories={categories} />

      {Math.ceil(total / PAGE_SIZE) > 1 && (
        <p className="mt-3 text-sm text-slate-600">
          Página {page} · {total} gastos
        </p>
      )}
    </div>
  )
}
