import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { DevelopmentRequestsPanel } from '@/components/development-requests-panel'
import { prisma } from '@/lib/prisma'

export default async function SolicitudesDesarrolloPage() {
  await requirePathAccess('/solicitudes-desarrollo')

  const rows = await prisma.developmentRequest.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  const items = rows.map((r) => ({
    id: r.id,
    message: r.message,
    authorName: r.authorName,
    createdAt: r.createdAt.toISOString(),
  }))

  return (
    <div>
      <PageHeader
        title="Solicitudes desarrollo"
        description="Pedidos de mejoras, ideas y bugs del equipo. Todos pueden cargar y ver el listado."
      />
      <DevelopmentRequestsPanel items={items} />
    </div>
  )
}
