import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function DeudoresPage() {
  await requirePathAccess('/deudores')
  return (
    <ModulePlaceholder
      title="Deudores"
      description="Pacientes con saldo pendiente, ordenados por deuda."
      phaseHint="Se implementa en la Fase 5."
    />
  )
}
