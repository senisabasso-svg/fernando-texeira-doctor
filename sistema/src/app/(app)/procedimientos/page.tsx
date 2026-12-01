import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function ProcedimientosPage() {
  await requirePathAccess('/procedimientos')
  return (
    <ModulePlaceholder
      title="Procedimientos"
      description="Lista de precios del consultorio."
      phaseHint="Se implementa en la Fase 5."
    />
  )
}
