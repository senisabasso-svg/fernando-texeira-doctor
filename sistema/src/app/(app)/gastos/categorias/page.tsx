import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { ExpenseCategoriesAdmin } from '@/components/expense-categories-admin'
import { prisma } from '@/lib/prisma'

export default async function GastosCategoriasPage() {
  await requirePathAccess('/gastos/categorias')
  const categories = await prisma.expenseCategory.findMany({
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
  })

  return (
    <div>
      <PageHeader
        title="Categorías de gastos"
        description="ABM simple. Las categorías se desactivan, no se borran."
      />
      <ExpenseCategoriesAdmin categories={categories} />
    </div>
  )
}
