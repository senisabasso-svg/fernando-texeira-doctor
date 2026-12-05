import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { DevelopmentRequestsPanel } from '@/components/development-requests-panel'
import { prisma } from '@/lib/prisma'

export default async function SolicitudesDesarrolloPage() {
  await requirePathAccess('/solicitudes-desarrollo')

  const rows = await prisma.developmentRequest.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      replies: { orderBy: { createdAt: 'asc' } },
    },
  })

  const items = rows.map((r) => ({
    id: r.id,
    message: r.message,
    authorName: r.authorName,
    createdAt: r.createdAt.toISOString(),
    replies: r.replies.map((reply) => ({
      id: reply.id,
      message: reply.message,
      authorName: reply.authorName,
      createdAt: reply.createdAt.toISOString(),
    })),
  }))

  return (
    <div>
      <PageHeader
        title="Solicitudes desarrollo"
        description="Pedidos de mejoras e ideas del equipo. Todos pueden cargar, ver y responder."
      />
      <DevelopmentRequestsPanel items={items} />
    </div>
  )
}
