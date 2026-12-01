import { notFound } from 'next/navigation'
import { requirePathAccess } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'
import { getSettings } from '@/lib/settings'
import { formatDate } from '@/lib/dates'
import { formatMoney, paymentBalance, toNumber } from '@/lib/money'
import { patientFullName } from '@/lib/patients'
import { PrintReceiptActions } from '@/components/print-receipt-actions'

export default async function ComprobantePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePathAccess('/pagos')
  const { id: raw } = await params
  const id = Number(raw)
  const [payment, settings] = await Promise.all([
    prisma.payment.findFirst({
      where: { id, deletedAt: null },
      include: {
        patient: true,
        doctor: { select: { name: true, specialty: true, licenseId: true } },
        items: { orderBy: { id: 'asc' } },
      },
    }),
    getSettings(),
  ])
  if (!payment) notFound()

  const balance = paymentBalance(payment.total, payment.amountReceived)
  const discountLabel =
    payment.discountType === 'PERCENTAGE'
      ? `${toNumber(payment.discountValue)}%`
      : payment.discountType === 'AMOUNT'
        ? formatMoney(payment.discountValue, settings.currencySymbol)
        : '—'

  return (
    <div>
      <PrintReceiptActions paymentId={payment.id} />

      <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold text-slate-900">{settings.clinicName}</h1>
          {settings.headline && <p className="text-sm text-slate-600">{settings.headline}</p>}
          <div className="mt-2 space-y-0.5 text-sm text-slate-600">
            {settings.address && <p>{settings.address}</p>}
            {(settings.phone || settings.email) && (
              <p>
                {[settings.phone, settings.email].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </header>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Paciente
            </p>
            <p className="mt-1 font-medium text-slate-900">{patientFullName(payment.patient)}</p>
            {payment.patient.documentId && (
              <p className="text-sm text-slate-600">CI {payment.patient.documentId}</p>
            )}
            <p className="text-sm text-slate-600">Historia #{payment.patient.id}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Comprobante
            </p>
            <p className="mt-1 text-lg font-semibold">#{payment.id}</p>
            <p className="text-sm text-slate-600">Fecha {formatDate(payment.issuedAt)}</p>
            <p className="text-sm text-slate-600">Dr/a. {payment.doctor.name}</p>
          </div>
        </div>

        <table className="mt-8 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
              <th className="py-2 pr-2">Detalle</th>
              <th className="py-2 pr-2">Cant.</th>
              <th className="py-2 pr-2">P. unit.</th>
              <th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {payment.items.map((item) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-2 pr-2">{item.description}</td>
                <td className="py-2 pr-2">{item.quantity}</td>
                <td className="py-2 pr-2">
                  {formatMoney(item.unitPrice, settings.currencySymbol)}
                </td>
                <td className="py-2 text-right">
                  {formatMoney(item.lineTotal, settings.currencySymbol)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 ml-auto w-full max-w-xs space-y-1 text-sm">
          <Row
            label="Subtotal"
            value={formatMoney(payment.subtotal, settings.currencySymbol)}
          />
          <Row label={`Descuento (${discountLabel})`} value={formatMoney(
            Math.max(0, toNumber(payment.subtotal) - toNumber(payment.total)),
            settings.currencySymbol,
          )} />
          <Row
            label="TOTAL"
            value={formatMoney(payment.total, settings.currencySymbol)}
            strong
          />
          <Row
            label="Recibido"
            value={formatMoney(payment.amountReceived, settings.currencySymbol)}
          />
          <Row
            label="SALDO"
            value={formatMoney(balance, settings.currencySymbol)}
            strong
          />
        </div>

        {payment.notes && (
          <p className="mt-8 text-sm text-slate-600">
            <span className="font-semibold text-slate-800">Notas: </span>
            {payment.notes}
          </p>
        )}
      </article>
    </div>
  )
}

function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className={`flex justify-between ${strong ? 'text-base font-semibold' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}
