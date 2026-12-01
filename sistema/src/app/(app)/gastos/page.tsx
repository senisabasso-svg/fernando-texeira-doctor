import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function GastosPage() {
  await requirePathAccess('/gastos')
  return (
    <ModulePlaceholder
      title="Gastos"
      description="Egresos del consultorio con filtro por fecha y categoría."
      phaseHint="Se implementa en la Fase 6."
    />
  )
}
