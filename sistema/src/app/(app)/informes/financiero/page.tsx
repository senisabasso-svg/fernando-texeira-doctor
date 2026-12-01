import { requireRole } from '@/lib/auth-guards'
import { ModulePlaceholder } from '@/components/module-placeholder'

export default async function InformeFinancieroPage() {
  await requireRole(['ADMIN', 'ACCOUNTANT'])
  return (
    <ModulePlaceholder
      title="Informe financiero"
      description="KPIs, tablas, gráficos y exportación CSV/PDF."
      phaseHint="Se implementa en la Fase 6."
    />
  )
}
