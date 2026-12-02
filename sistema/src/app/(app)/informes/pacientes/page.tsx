import Link from 'next/link'
import type { ReactNode } from 'react'
import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { DateRangeFilter } from '@/components/date-range-filter'
import { HorizontalBarChart, PieChart } from '@/components/simple-charts'
import { ReportExportButtons } from '@/components/report-export-buttons'
import { MoneyDisplay } from '@/components/money-display'
import { prisma } from '@/lib/prisma'
import { toNumber } from '@/lib/money'
import { patientFullName } from '@/lib/patients'
import { combineClinicDateTime, clinicDayBounds } from '@/lib/tz'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'

const TOP_N = 15
const PIE_TOP = 8

function yearBounds() {
  const y = new Date().getFullYear()
  return {
    from: `${y}-01-01`,
    to: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
  }
}

export default async function InformePacientesPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string }>
}) {
  await requireRole(['ADMIN', 'ACCOUNTANT', 'DOCTOR', 'ASSISTANT'])
  const params = await searchParams
  const defaults = yearBounds()
  const desde = params.desde ?? defaults.from
  const hasta = params.hasta ?? defaults.to
  const from = combineClinicDateTime(desde, '00:00')
  const to = clinicDayBounds(combineClinicDateTime(hasta, '12:00')).end

  const [mostBooked, mostCancelled, topDebt, statusCounts] = await Promise.all([
    prisma.$queryRaw<
      Array<{ patientId: number; firstName: string; lastName: string; total: bigint }>
    >`
      SELECT p.id AS "patientId", p."firstName", p."lastName", COUNT(a.id)::bigint AS total
      FROM "Appointment" a
      INNER JOIN "Patient" p ON p.id = a."patientId"
      WHERE a."deletedAt" IS NULL
        AND p."deletedAt" IS NULL
        AND a.status <> 'CANCELLED'
        AND a."startsAt" >= ${from}
        AND a."startsAt" < ${to}
      GROUP BY p.id, p."firstName", p."lastName"
      ORDER BY total DESC
      LIMIT ${TOP_N}
    `,
    prisma.$queryRaw<
      Array<{ patientId: number; firstName: string; lastName: string; total: bigint }>
    >`
      SELECT p.id AS "patientId", p."firstName", p."lastName", COUNT(a.id)::bigint AS total
      FROM "Appointment" a
      INNER JOIN "Patient" p ON p.id = a."patientId"
      WHERE a."deletedAt" IS NULL
        AND p."deletedAt" IS NULL
        AND a.status = 'CANCELLED'
        AND a."startsAt" >= ${from}
        AND a."startsAt" < ${to}
      GROUP BY p.id, p."firstName", p."lastName"
      ORDER BY total DESC
      LIMIT ${TOP_N}
    `,
    prisma.$queryRaw<
      Array<{ patientId: number; firstName: string; lastName: string; balance: unknown }>
    >`
      SELECT p.id AS "patientId", p."firstName", p."lastName",
             COALESCE(SUM(pay.total - pay."amountReceived"), 0) AS balance
      FROM "Payment" pay
      INNER JOIN "Patient" p ON p.id = pay."patientId"
      WHERE pay."deletedAt" IS NULL
        AND p."deletedAt" IS NULL
      GROUP BY p.id, p."firstName", p."lastName"
      HAVING SUM(pay.total - pay."amountReceived") > 0
      ORDER BY balance DESC
      LIMIT ${TOP_N}
    `,
    prisma.appointment.groupBy({
      by: ['status'],
      where: {
        deletedAt: null,
        startsAt: { gte: from, lt: to },
        patient: { deletedAt: null },
      },
      _count: { _all: true },
    }),
  ])

  const bookedPoints = mostBooked.map((r) => ({
    label: patientFullName(r),
    value: Number(r.total),
    href: `/pacientes/${r.patientId}`,
  }))
  const cancelledPoints = mostCancelled.map((r) => ({
    label: patientFullName(r),
    value: Number(r.total),
    href: `/pacientes/${r.patientId}`,
  }))
  const debtPoints = topDebt.map((r) => ({
    label: patientFullName(r),
    value: toNumber(r.balance as string | number),
    href: `/pacientes/${r.patientId}`,
  }))

  const statusOrder = ['SCHEDULED', 'CONFIRMED', 'ATTENDED', 'NO_SHOW', 'CANCELLED'] as const
  const statusMap = new Map(statusCounts.map((r) => [r.status, r._count._all]))
  const statusPie = statusOrder
    .map((status) => ({
      label: APPOINTMENT_STATUS_LABELS[status] ?? status,
      value: statusMap.get(status) ?? 0,
    }))
    .filter((s) => s.value > 0)

  const cancelledTotal = statusMap.get('CANCELLED') ?? 0
  const keptTotal = [...statusMap.entries()]
    .filter(([s]) => s !== 'CANCELLED')
    .reduce((acc, [, n]) => acc + n, 0)
  const outcomePie = [
    { label: 'Vigentes / otros', value: keptTotal },
    { label: 'Canceladas', value: cancelledTotal },
  ].filter((s) => s.value > 0)

  const cancelledSharePie = cancelledPoints.slice(0, PIE_TOP).map((p) => ({
    label: p.label,
    value: p.value,
  }))
  const cancelledRest = cancelledPoints.slice(PIE_TOP).reduce((acc, p) => acc + p.value, 0)
  if (cancelledRest > 0) {
    cancelledSharePie.push({ label: 'Otros pacientes', value: cancelledRest })
  }

  const exportRows = [
    ...bookedPoints.map((p) => ({
      ranking: 'Más consultas agendadas',
      paciente: p.label,
      valor: p.value,
    })),
    ...cancelledPoints.map((p) => ({
      ranking: 'Más cancelaciones',
      paciente: p.label,
      valor: p.value,
    })),
    ...debtPoints.map((p) => ({
      ranking: 'Mayor deuda',
      paciente: p.label,
      valor: p.value,
    })),
  ]

  return (
    <div>
      <PageHeader
        title="Informe de pacientes"
        description="Top pacientes por turnos agendados, cancelaciones y deuda pendiente."
        actions={
          <ReportExportButtons
            filename={`informe-pacientes-${desde}_${hasta}`}
            rows={exportRows}
          />
        }
      />

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="mb-2 text-xs text-slate-500">
          El rango aplica a turnos (agendados / cancelados). La deuda muestra el saldo pendiente
          actual.
        </p>
        <DateRangeFilter from={desde} to={hasta} action="/informes/pacientes" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link
          href="/informes/financiero"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
        >
          Ir a informe financiero
        </Link>
        <Link
          href="/deudores"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
        >
          Ver deudores
        </Link>
      </div>

      <section className="mb-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Gráficas</h2>
            <p className="mt-1 text-sm text-slate-600">
              Distribución circular del período filtrado ({desde} → {hasta}).
            </p>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <PieChart
            title="Consultas canceladas vs resto"
            donut
            centerLabel="turnos"
            slices={outcomePie}
            colors={['#0f766e', '#be123c']}
            emptyLabel="Sin turnos en el período."
          />
          <PieChart
            title="Turnos por estado"
            donut
            centerLabel="estados"
            slices={statusPie}
            colors={['#1d4ed8', '#0891b2', '#0f766e', '#b45309', '#be123c']}
            emptyLabel="Sin turnos en el período."
          />
          <PieChart
            title={`Quién más canceló (top ${PIE_TOP})`}
            donut
            centerLabel="cancel."
            slices={cancelledSharePie}
            colors={['#be123c', '#e11d48', '#f43f5e', '#fb7185', '#9f1239', '#881337', '#334155', '#64748b']}
            emptyLabel="Sin cancelaciones en el período."
          />
        </div>
      </section>

      <div className="mb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Rankings</h2>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <HorizontalBarChart
          title={`Más consultas agendadas (top ${TOP_N})`}
          points={bookedPoints}
          color="#0f766e"
          emptyLabel="Sin turnos en el período."
        />
        <HorizontalBarChart
          title={`Más cancelaciones (top ${TOP_N})`}
          points={cancelledPoints}
          color="#be123c"
          emptyLabel="Sin cancelaciones en el período."
        />
        <HorizontalBarChart
          title={`Mayor deuda pendiente (top ${TOP_N})`}
          points={debtPoints}
          color="#b45309"
          formatValue={(n) =>
            n.toLocaleString('es-UY', { style: 'currency', currency: 'UYU', maximumFractionDigits: 0 })
          }
          emptyLabel="Nadie con saldo pendiente."
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <RankingTable
          title="Detalle · agendados"
          rows={bookedPoints.map((p) => ({
            label: p.label,
            href: p.href!,
            value: <span className="tabular-nums">{p.value}</span>,
          }))}
        />
        <RankingTable
          title="Detalle · cancelados"
          rows={cancelledPoints.map((p) => ({
            label: p.label,
            href: p.href!,
            value: <span className="tabular-nums">{p.value}</span>,
          }))}
        />
        <RankingTable
          title="Detalle · deuda"
          rows={debtPoints.map((p) => ({
            label: p.label,
            href: p.href!,
            value: <MoneyDisplay value={p.value} emphasize />,
          }))}
        />
      </div>
    </div>
  )
}

function RankingTable({
  title,
  rows,
}: {
  title: string
  rows: Array<{ label: string; href: string; value: ReactNode }>
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">{title}</div>
      <table className="min-w-full text-left text-sm">
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-slate-500">Sin datos.</td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={r.href} className="border-t border-slate-100">
                <td className="px-4 py-2 text-slate-500">{i + 1}</td>
                <td className="px-4 py-2">
                  <Link href={r.href} className="text-slate-800 hover:text-teal-700">
                    {r.label}
                  </Link>
                </td>
                <td className="px-4 py-2 text-right">{r.value}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
