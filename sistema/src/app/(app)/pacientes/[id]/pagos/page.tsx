import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { requirePathAccess } from '@/lib/auth-guards'
import { PatientProfileHeader } from '@/components/patient-profile-header'
import { MoneyDisplay } from '@/components/money-display'
import { EmptyState } from '@/components/empty-state'
import { getPatientOr404 } from '@/lib/patient-queries'
import { formatDate } from '@/lib/dates'
import { paymentBalance, toNumber } from '@/lib/money'

const PAGE_SIZE = 25

export default async function PacientePagosPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}`)
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const { patient, balance } = await getPatientOr404(id)

  const where = { patientId: id, deletedAt: null }

  const [total, payments, aggregates] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: { doctor: { select: { name: true } } },
      orderBy: { issuedAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.payment.aggregate({
      where,
      _sum: { total: true, amountReceived: true },
    }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const sumTotal = toNumber(aggregates._sum.total)
  const sumReceived = toNumber(aggregates._sum.amountReceived)
  const sumBalance = Math.round((sumTotal - sumReceived) * 100) / 100

  return (
    <div>
      <PatientProfileHeader patient={patient} balance={balance} activeTab="pagos" />

      {payments.length === 0 ? (
        <EmptyState
          title="Sin cobros"
          description="Todavía no hay comprobantes para este paciente."
          action={
            <Link
              href={`/pagos/nuevo?paciente=${id}`}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Registrar cobro
            </Link>
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">N°</th>
                    <th className="px-4 py-3 font-semibold">Fecha</th>
                    <th className="px-4 py-3 font-semibold">Doctor</th>
                    <th className="px-4 py-3 font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold">Recibido</th>
                    <th className="px-4 py-3 font-semibold">Saldo</th>
                    <th className="px-4 py-3 font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const saldo = paymentBalance(p.total, p.amountReceived)
                    return (
                      <tr key={p.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-medium">{p.id}</td>
                        <td className="px-4 py-3">{formatDate(p.issuedAt)}</td>
                        <td className="px-4 py-3">{p.doctor.name}</td>
                        <td className="px-4 py-3">
                          <MoneyDisplay value={p.total} />
                        </td>
                        <td className="px-4 py-3">
                          <MoneyDisplay value={p.amountReceived} />
                        </td>
                        <td className="px-4 py-3">
                          <MoneyDisplay value={saldo} emphasize />
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/pagos/${p.id}/comprobante`}
                            className="text-xs font-medium text-teal-700 hover:underline"
                          >
                            Ver comprobante
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
            <Totalizer label="Total facturado" value={sumTotal} />
            <Totalizer label="Total recibido" value={sumReceived} />
            <Totalizer label="Saldo pendiente" value={sumBalance} emphasize />
          </div>
        </>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex justify-between text-sm">
          <p className="text-slate-600">
            Página {page} de {totalPages}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/pacientes/${id}/pagos?page=${page - 1}`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/pacientes/${id}/pagos?page=${page + 1}`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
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

function Totalizer({
  label,
  value,
  emphasize,
}: {
  label: string
  value: number
  emphasize?: boolean
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg">
        <MoneyDisplay value={value} emphasize={emphasize} />
      </p>
    </div>
  )
}
