import Link from 'next/link'
import { requireSession } from '@/lib/auth-guards'
import { ROLE_LABELS } from '@/lib/roles'
import { PageHeader } from '@/components/page-header'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const session = await requireSession()
  const params = await searchParams

  return (
    <div>
      <PageHeader
        title="Inicio"
        description={`Hola ${session.user.name} · ${ROLE_LABELS[session.user.role]}`}
      />

      {params.error === 'sin-permiso' && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No tenés permiso para esa sección.
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Turnos de hoy', href: '/agenda/dia', value: '—' },
          { label: 'Turnos de la semana', href: '/agenda', value: '—' },
          { label: 'Pacientes activos', href: '/pacientes', value: '—' },
          { label: 'Cobrado este mes', href: '/pagos', value: '—' },
          { label: 'Deuda pendiente', href: '/deudores', value: '—' },
        ].map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {card.label}
            </p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{card.value}</p>
            <p className="mt-1 text-xs text-slate-500">Se completa en fases siguientes</p>
          </Link>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Calendario</h2>
        <p className="mt-2 text-sm text-slate-600">
          El calendario completo llega en la Fase 4. Por ahora usá{' '}
          <Link href="/agenda" className="font-medium text-teal-700 hover:underline">
            Agenda → Calendario
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
