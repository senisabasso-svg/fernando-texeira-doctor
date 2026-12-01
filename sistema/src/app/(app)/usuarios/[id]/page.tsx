import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { UserForm } from '@/components/user-form'

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('ADMIN')
  const { id } = await params
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      phone: true,
      address: true,
      specialty: true,
      licenseId: true,
      isActive: true,
    },
  })
  if (!user) notFound()

  return (
    <div>
      <PageHeader title="Editar usuario" description={user.email} />
      <UserForm mode="edit" initial={user} />
    </div>
  )
}
