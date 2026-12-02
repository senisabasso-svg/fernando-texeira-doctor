import { requireSession } from '@/lib/auth-guards'
import { canAccessClinical } from '@/lib/roles'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { AdminAssistantChat } from '@/components/admin-assistant-chat'

export default async function AsistentePage() {
  const session = await requireSession()
  if (!canAccessClinical(session.user.role) || session.user.role === 'LAB') {
    redirect('/?error=sin-permiso')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asistente"
        description="Consultá pacientes, turnos y la agenda con datos reales del sistema."
      />
      <AdminAssistantChat />
    </div>
  )
}
