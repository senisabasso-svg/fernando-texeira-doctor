import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { UserForm } from '@/components/user-form'

export default async function NewUserPage() {
  await requireRole('ADMIN')
  return (
    <div>
      <PageHeader title="Nuevo usuario" description="Alta de cuenta del sistema." />
      <UserForm mode="create" />
    </div>
  )
}
