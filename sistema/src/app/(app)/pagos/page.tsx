import Link from 'next/link'
import { Prisma } from '@prisma/client'
import { requirePathAccess, requireSession } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import { MoneyDisplay } from '@/components/money-display'
import { DateRangeFilter } from '@/components/date-range-filter'
import { PaymentRowActions } from '@/components/payments-actions'
import { prisma } from '@/lib/prisma'
import { getActiveDoctors } from '@/lib/patient-queries'
import { formatDate } from '@/lib/dates'
import { paymentBalance, toNumber } from '@/lib/money'
import { patientFullName } from '@/lib/patients'

const PAGE_SIZE = 25

export default async function PagosPage({
  searchParams,
}: {
  searchParams: Promise<{
    desde?: string
    hasta?: string
    doctorId?: string
    paciente?: string
    saldo?: string
    page?: string
  }>
}) {
  const session = await requireSession()
  await requirePathAccess('/pagos')
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const doctorId = params.doctorId || undefined
  const patientId = params.paciente ? Number(params.paciente) : undefined
  const onlyBalance = params.saldo === '1'

  const from = params.desde ? new Date(`${params.desde}T00:00:00`) : undefined
  const to = params.hasta ? new Date(`${params.hasta}T23:59:59`) : undefined

  const where: Prisma.PaymentWhereInput = {
    deletedAt: null,
    ...(doctorId ? { doctorId } : {}),
    ...(patientId && Number.isFinite(patientId) ? { patientId } : {}),
    ...(from || to
      ? {
          issuedAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  }

  let paymentIdsWithBalance: number[] | null = null
  if (onlyBalance) {
    const rows = await prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM "Payment"
      WHERE "deletedAt" IS NULL AND total > "amountReceived"
    `
    paymentIdsWithBalance = rows.map((r) => Number(r.id))
    where.id = { in: paymentIdsWithBalance.length ? paymentIdsWithBalance : [-1] }
  }

  const [total, payments, aggregates, doctors] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: {
        patient: { select: { id: true, firstName: true, lastName: true } },
        doctor: { select: { name: true } },
      },
      orderBy: { issuedAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.payment.aggregate({
      where,
      _sum: { total: true, amountReceived: true },
      _count: true,
    }),
    getActiveDoctors(),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const sumTotal = toNumber(aggregates._sum.total)
  const sumReceived = toNumber(aggregates._sum.amountReceived)
  const sumBalance = Math.round((sumTotal - sumReceived) * 100) / 100

  return (
    <div>
      <PageHeader
        title="Pagos"
        description="Cobros del consultorio con totales del filtro aplicado."
        actions={
          <Link
            href="/pagos/nuevo"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Nuevo cobro
          </Link>
        }
      />

      <div className="mb-4 grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <DateRangeFilter
          from={params.desde}
          to={params.hasta}
          action="/pagos"
          preserve={{
            doctorId,
            paciente: params.paciente,
            saldo: onlyBalance ? '1' : undefined,
          }}
        />
        <form method="get" action="/pagos" className="flex flex-wrap items-end gap-2">
          {params.desde && <input type="hidden" name="desde" value={params.desde} />}
          {params.hasta && <input type="hidden" name="hasta" value={params.hasta} />}
          <select
            name="doctorId"
            defaultValue={doctorId ?? ''}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Todos los doctores</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            name="paciente"
            defaultValue={params.paciente ?? ''}
            placeholder="ID paciente"
            className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <input type="checkbox" name="saldo" value="1" defaultChecked={onlyBalance} />
            Solo con saldo
          </label>
          <button type="submit" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium">
            Filtrar
          </button>
        </form>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Summary label="Total facturado" value={sumTotal} />
        <Summary label="Total recibido" value={sumReceived} />
        <Summary label="Saldo del filtro" value={sumBalance} emphasize />
      </div>

      {payments.length === 0 ? (
        <EmptyState
          title="Sin cobros"
          description="No hay comprobantes con esos filtros."
          action={
            <Link href="/pagos/nuevo" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
              Nuevo cobro
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">N°</th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Paciente</th>
                  <th className="px-3 py-2">Doctor</th>
                  <th className="px-3 py-2">Total</th>
                  <th className="px-3 py-2">Recibido</th>
                  <th className="px-3 py-2">Saldo</th>
                  <th className="px-3 py-2">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const saldo = paymentBalance(p.total, p.amountReceived)
                  return (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium">{p.id}</td>
                      <td className="px-3 py-2">{formatDate(p.issuedAt)}</td>
                      <td className="px-3 py-2">
                        <Link href={`/pacientes/${p.patient.id}`} className="text-teal-800 hover:underline">
                          {patientFullName(p.patient)}
                        </Link>
                      </td>
                      <td className="px-3 py-2">{p.doctor.name}</td>
                      <td className="px-3 py-2">
                        <MoneyDisplay value={p.total} />
                      </td>
                      <td className="px-3 py-2">
                        <MoneyDisplay value={p.amountReceived} />
                      </td>
                      <td className="px-3 py-2">
                        <MoneyDisplay value={saldo} emphasize />
                      </td>
                      <td className="px-3 py-2">
                        <PaymentRowActions
                          paymentId={p.id}
                          canVoid={session.user.role === 'ADMIN'}
                          patientName={patientFullName(p.patient)}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex justify-between text-sm">
          <p className="text-slate-600">
            Página {page} de {totalPages} · {total} comprobantes
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/pagos?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(page - 1) } as Record<string, string>).toString()}`}
                className="rounded-lg border px-3 py-1.5"
              >
                Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/pagos?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(page + 1) } as Record<string, string>).toString()}`}
                className="rounded-lg border px-3 py-1.5"
              >
                Siguiente
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Summary({
  label,
  value,
  emphasize,
}: {
  label: string
  value: number
  emphasize?: boolean
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl">
        <MoneyDisplay value={value} emphasize={emphasize} />
      </p>
    </div>
  )
}
