import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function AgendaDiaPage() {
  await requirePathAccess('/agenda/dia')
  return (
    <ModulePlaceholder
      title="Agenda del día"
      description="Lista imprimible del día con cambio rápido de estado (Atendido / No asistió)."
      phaseHint="Se implementa en la Fase 4."
    />
  )
}
