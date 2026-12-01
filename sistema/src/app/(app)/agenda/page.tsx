import { requirePathAccess } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function AgendaPage() {
  await requirePathAccess('/agenda')
  return (
    <ModulePlaceholder
      title="Calendario"
      description="Vista mes / semana / día / lista con filtros por doctor, categoría y estado."
      phaseHint="Se implementa en la Fase 4 (FullCalendar + turnos + solapamientos)."
    />
  )
}
