import { CategoriesAdmin } from '@/components/categories-admin'
import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { prisma } from '@/lib/prisma'

export default async function AgendaCategoriasPage() {
  await requireRole('ADMIN')
  const categories = await prisma.appointmentCategory.findMany({
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    include: {
      _count: { select: { appointments: true } },
    },
  })

  return (
    <div>
      <PageHeader
        title="Categorías de turno"
        description="Nombre, color único entre activas y desactivación (sin borrado físico)."
      />
      <CategoriesAdmin
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
          isActive: c.isActive,
          appointmentsCount: c._count.appointments,
        }))}
      />
    </div>
  )
}
