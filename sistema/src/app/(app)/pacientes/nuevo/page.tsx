import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function NuevoPacientePage() {
  await requirePathAccess('/pacientes/nuevo')
  return (
    <ModulePlaceholder
      title="Nuevo paciente"
      description="Alta completa en página (no modal)."
      phaseHint="Se implementa en la Fase 3."
    />
  )
}
