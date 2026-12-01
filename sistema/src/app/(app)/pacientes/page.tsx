import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function PacientesPage() {
  await requirePathAccess('/pacientes')
  return (
    <ModulePlaceholder
      title="Pacientes"
      description="Listado con búsqueda, filtros, saldo y acceso a la ficha."
      phaseHint="Se implementa en la Fase 3."
    />
  )
}
