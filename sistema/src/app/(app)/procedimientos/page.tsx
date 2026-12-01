import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { ProceduresAdmin } from '@/components/procedures-admin'
import { prisma } from '@/lib/prisma'

export default async function ProcedimientosPage() {
  const session = await requirePathAccess('/procedimientos')
  const canManage = ['ADMIN', 'DOCTOR', 'ASSISTANT'].includes(session.user.role)
  const procedures = await prisma.procedure.findMany({
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    include: { _count: { select: { items: true } } },
  })

  return (
    <div>
      <PageHeader
        title="Procedimientos"
        description="Lista de precios. Los usados en cobros se desactivan, no se borran."
      />
      <ProceduresAdmin
        canManage={canManage}
        procedures={procedures.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          price: p.price,
          isActive: p.isActive,
          itemsCount: p._count.items,
        }))}
      />
    </div>
  )
}
