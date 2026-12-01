import { requireSession } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { ProfilePasswordForm } from '@/components/profile-password-form'
import { ROLE_LABELS } from '@/lib/roles'

export default async function ProfilePage() {
  const session = await requireSession()
  return (
    <div>
      <PageHeader title="Mi perfil" description="Datos de tu cuenta y cambio de contraseña." />
      <div className="mb-6 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <dl className="grid gap-3 text-sm">
          <div>
            <dt className="text-slate-500">Nombre</dt>
            <dd className="font-medium text-slate-900">{session.user.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-medium text-slate-900">{session.user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Rol</dt>
            <dd className="font-medium text-slate-900">{ROLE_LABELS[session.user.role]}</dd>
          </div>
        </dl>
      </div>
      <ProfilePasswordForm />
    </div>
  )
}
