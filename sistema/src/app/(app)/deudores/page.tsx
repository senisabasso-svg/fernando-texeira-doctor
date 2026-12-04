import Link from 'next/link'
import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import { MoneyDisplay } from '@/components/money-display'
import { WhatsAppButton } from '@/components/whatsapp-button'
import { DebtorsExportButton } from '@/components/debtors-export-button'
import { prisma } from '@/lib/prisma'
import { toNumber } from '@/lib/money'
import { formatDate } from '@/lib/dates'
import { patientFullName } from '@/lib/patients'
import { differenceInCalendarDays } from 'date-fns'

export default async function DeudoresPage() {
  await requirePathAccess('/deudores')

  const rows = await prisma.$queryRaw<
    Array<{
      patientId: number
      firstName: string
      lastName: string
      phone: string | null
      balance: unknown
      lastPaymentAt: Date | null
    }>
  >`
    SELECT p.id AS "patientId",
           p."firstName",
           p."lastName",
           p.phone,
           COALESCE(SUM(pay.total - pay."amountReceived"), 0) AS balance,
           MAX(pay."issuedAt") AS "lastPaymentAt"
    FROM "Patient" p
    INNER JOIN "Payment" pay ON pay."patientId" = p.id AND pay."deletedAt" IS NULL
    WHERE p."deletedAt" IS NULL
    GROUP BY p.id, p."firstName", p."lastName", p.phone
    HAVING SUM(pay.total - pay."amountReceived") > 0
    ORDER BY balance DESC
  `

  const exportRows = rows.map((r) => ({
    paciente: patientFullName(r),
    telefono: r.phone ?? '',
    saldo: toNumber(r.balance as string | number),
    ultimoPago: r.lastPaymentAt ? formatDate(r.lastPaymentAt) : '',
    diasDesdeUltimoPago: r.lastPaymentAt
      ? differenceInCalendarDays(new Date(), r.lastPaymentAt)
      : '',
  }))

  return (
    <div>
      <PageHeader
        title="Deudores"
        description="Pacientes con saldo mayor a cero, ordenados por deuda."
        actions={<DebtorsExportButton rows={exportRows} />}
      />

      {rows.length === 0 ? (
        <EmptyState
          title="Sin deudores"
          description="No hay saldos pendientes en este momento."
        />
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {rows.map((r) => {
              const balance = toNumber(r.balance as string | number)
              const days = r.lastPaymentAt
                ? differenceInCalendarDays(new Date(), r.lastPaymentAt)
                : null
              return (
                <li
                  key={r.patientId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <Link
                    href={`/pacientes/${r.patientId}`}
                    className="font-semibold text-teal-800 hover:underline"
                  >
                    {patientFullName(r)}
                  </Link>
                  <p className="mt-1 text-sm text-slate-600">{r.phone ?? 'Sin teléfono'}</p>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-slate-500">Saldo</p>
                      <MoneyDisplay value={balance} emphasize />
                      <p className="mt-1 text-xs text-slate-500">
                        Último pago: {formatDate(r.lastPaymentAt)}
                        {days != null ? ` · ${days} d` : ''}
                      </p>
                    </div>
                    <WhatsAppButton
                      phone={r.phone}
                      message={`Hola ${r.firstName}, te escribimos del consultorio. Tenés un saldo pendiente de $${balance.toFixed(2)}. ¿Podemos coordinar el pago?`}
                    />
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Paciente</th>
                    <th className="px-4 py-3">Teléfono</th>
                    <th className="px-4 py-3">Saldo</th>
                    <th className="px-4 py-3">Último pago</th>
                    <th className="px-4 py-3">Días</th>
                    <th className="px-4 py-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const balance = toNumber(r.balance as string | number)
                    const days = r.lastPaymentAt
                      ? differenceInCalendarDays(new Date(), r.lastPaymentAt)
                      : null
                    return (
                      <tr key={r.patientId} className="border-t border-slate-100">
                        <td className="px-4 py-3">
                          <Link
                            href={`/pacientes/${r.patientId}`}
                            className="font-medium text-teal-800 hover:underline"
                          >
                            {patientFullName(r)}
                          </Link>
                        </td>
                        <td className="px-4 py-3">{r.phone ?? '—'}</td>
                        <td className="px-4 py-3">
                          <MoneyDisplay value={balance} emphasize />
                        </td>
                        <td className="px-4 py-3">{formatDate(r.lastPaymentAt)}</td>
                        <td className="px-4 py-3">{days ?? '—'}</td>
                        <td className="px-4 py-3">
                          <WhatsAppButton
                            phone={r.phone}
                            message={`Hola ${r.firstName}, te escribimos del consultorio. Tenés un saldo pendiente de $${balance.toFixed(2)}. ¿Podemos coordinar el pago?`}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
