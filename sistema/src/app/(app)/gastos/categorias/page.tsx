import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function GastosCategoriasPage() {
  await requirePathAccess('/gastos/categorias')
  return (
    <ModulePlaceholder
      title="Categorías de gasto"
      description="ABM de categorías de egresos."
      phaseHint="Se implementa en la Fase 6."
    />
  )
}
