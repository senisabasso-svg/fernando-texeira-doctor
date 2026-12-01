import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function PagosPage() {
  await requirePathAccess('/pagos')
  return (
    <ModulePlaceholder
      title="Pagos"
      description="Listado de cobros con filtros, totales y paginación de servidor."
      phaseHint="Se implementa en la Fase 5."
    />
  )
}
