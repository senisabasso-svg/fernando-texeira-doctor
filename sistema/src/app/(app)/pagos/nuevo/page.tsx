import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function NuevoPagoPage() {
  await requirePathAccess('/pagos/nuevo')
  return (
    <ModulePlaceholder
      title="Nuevo cobro"
      description="Constructor por líneas con descuento, recibido y saldo."
      phaseHint="Se implementa en la Fase 5."
    />
  )
}
