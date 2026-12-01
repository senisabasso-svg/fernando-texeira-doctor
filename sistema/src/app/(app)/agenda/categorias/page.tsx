import { requireRole } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function AgendaCategoriasPage() {
  await requireRole('ADMIN')
  return (
    <ModulePlaceholder
      title="Categorías de turno"
      description="ABM de categorías con color único."
      phaseHint="Se implementa junto al calendario (Fase 4)."
    />
  )
}
