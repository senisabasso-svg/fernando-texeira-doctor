import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'

export default async function SettingsPage() {
  await requireRole('ADMIN')
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })

  return (
    <div>
      <PageHeader
        title="Configuración"
        description="Datos del consultorio, horarios y defaults. La edición completa se termina en la Fase 7."
      />
      <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Item label="Consultorio" value={settings?.clinicName} />
          <Item label="Titular / headline" value={settings?.headline} />
          <Item label="Dirección" value={settings?.address} />
          <Item label="Teléfono" value={settings?.phone} />
          <Item label="Email" value={settings?.email} />
          <Item label="Moneda" value={settings?.currencySymbol} />
          <Item label="Inicio jornada" value={settings?.workStartTime} />
          <Item label="Fin jornada" value={settings?.workEndTime} />
          <Item label="Duración turno (min)" value={String(settings?.defaultSlotMinutes ?? '—')} />
          <Item label="Días laborables" value={(settings?.workDays ?? []).join(', ')} />
        </dl>
      </div>
    </div>
  )
}

function Item({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{value || '—'}</dd>
    </div>
  )
}
