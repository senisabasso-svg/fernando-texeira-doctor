import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { DateRangeFilter } from '@/components/date-range-filter'
import { MoneyDisplay } from '@/components/money-display'
import { StatCard } from '@/components/stat-card'
import { BarCompareChart, PieChart } from '@/components/simple-charts'
import { ReportExportButtons } from '@/components/report-export-buttons'
import { prisma } from '@/lib/prisma'
import { toNumber } from '@/lib/money'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

function monthBounds(offset = 0) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)
  return {
    from: start.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
    to: end.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
  }
}

export default async function InformeFinancieroPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string }>
}) {
  await requireRole(['ADMIN', 'ACCOUNTANT'])
  const params = await searchParams
  const defaults = monthBounds(0)
  const desde = params.desde ?? defaults.from
  const hasta = params.hasta ?? defaults.to
  const from = new Date(`${desde}T00:00:00`)
  const to = new Date(`${hasta}T23:59:59`)

  const [incomeAgg, expenseAgg, debtGenerated, byProcedure, byDoctor, byExpenseCat, monthlyIncome, monthlyExpense] =
    await Promise.all([
      prisma.payment.aggregate({
        where: { deletedAt: null, issuedAt: { gte: from, lte: to } },
        _sum: { amountReceived: true, total: true },
      }),
      prisma.expense.aggregate({
        where: { deletedAt: null, incurredAt: { gte: from, lte: to } },
        _sum: { amount: true },
      }),
      prisma.$queryRaw<Array<{ debt: unknown }>>`
        SELECT COALESCE(SUM(total - "amountReceived"), 0) AS debt
        FROM "Payment"
        WHERE "deletedAt" IS NULL
          AND "issuedAt" >= ${from}
          AND "issuedAt" <= ${to}
          AND total > "amountReceived"
      `,
      prisma.$queryRaw<Array<{ name: string; total: unknown }>>`
        SELECT COALESCE(pr.name, pi.description) AS name,
               COALESCE(SUM(pi."lineTotal"), 0) AS total
        FROM "PaymentItem" pi
        INNER JOIN "Payment" p ON p.id = pi."paymentId"
        LEFT JOIN "Procedure" pr ON pr.id = pi."procedureId"
        WHERE p."deletedAt" IS NULL
          AND p."issuedAt" >= ${from}
          AND p."issuedAt" <= ${to}
        GROUP BY 1
        ORDER BY total DESC
      `,
      prisma.$queryRaw<Array<{ name: string; total: unknown }>>`
        SELECT u.name AS name, COALESCE(SUM(p."amountReceived"), 0) AS total
        FROM "Payment" p
        INNER JOIN "User" u ON u.id = p."doctorId"
        WHERE p."deletedAt" IS NULL
          AND p."issuedAt" >= ${from}
          AND p."issuedAt" <= ${to}
        GROUP BY u.name
        ORDER BY total DESC
      `,
      prisma.$queryRaw<Array<{ name: string; total: unknown }>>`
        SELECT c.name AS name, COALESCE(SUM(e.amount), 0) AS total
        FROM "Expense" e
        INNER JOIN "ExpenseCategory" c ON c.id = e."categoryId"
        WHERE e."deletedAt" IS NULL
          AND e."incurredAt" >= ${from}
          AND e."incurredAt" <= ${to}
        GROUP BY c.name
        ORDER BY total DESC
      `,
      prisma.$queryRaw<Array<{ month: Date; total: unknown }>>`
        SELECT date_trunc('month', "issuedAt") AS month,
               COALESCE(SUM("amountReceived"), 0) AS total
        FROM "Payment"
        WHERE "deletedAt" IS NULL
          AND "issuedAt" >= ${from}
          AND "issuedAt" <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
      prisma.$queryRaw<Array<{ month: Date; total: unknown }>>`
        SELECT date_trunc('month', "incurredAt") AS month,
               COALESCE(SUM(amount), 0) AS total
        FROM "Expense"
        WHERE "deletedAt" IS NULL
          AND "incurredAt" >= ${from}
          AND "incurredAt" <= ${to}
        GROUP BY 1
        ORDER BY 1
      `,
    ])

  const ingresos = toNumber(incomeAgg._sum.amountReceived)
  const egresos = toNumber(expenseAgg._sum.amount)
  const resultado = Math.round((ingresos - egresos) * 100) / 100
  const deudaPeriodo = toNumber(debtGenerated[0]?.debt as string | number)

  const incomeMap = new Map(
    monthlyIncome.map((r) => [format(new Date(r.month), 'yyyy-MM'), toNumber(r.total as string | number)]),
  )
  const expenseMap = new Map(
    monthlyExpense.map((r) => [format(new Date(r.month), 'yyyy-MM'), toNumber(r.total as string | number)]),
  )
  const months = Array.from(new Set([...incomeMap.keys(), ...expenseMap.keys()])).sort()
  const barPoints = months.map((m) => ({
    label: format(new Date(`${m}-01T12:00:00`), 'MMM yy', { locale: es }),
    income: incomeMap.get(m) ?? 0,
    expense: expenseMap.get(m) ?? 0,
  }))

  const pieSlices = byProcedure.slice(0, 7).map((r) => ({
    label: r.name,
    value: toNumber(r.total as string | number),
  }))

  const exportRows = [
    ...byProcedure.map((r) => ({
      tipo: 'Ingreso procedimiento',
      nombre: r.name,
      monto: toNumber(r.total as string | number),
    })),
    ...byDoctor.map((r) => ({
      tipo: 'Ingreso doctor',
      nombre: r.name,
      monto: toNumber(r.total as string | number),
    })),
    ...byExpenseCat.map((r) => ({
      tipo: 'Egreso categoría',
      nombre: r.name,
      monto: toNumber(r.total as string | number),
    })),
  ]

  return (
    <div>
      <PageHeader
        title="Informe financiero"
        description="Rango obligatorio. Totales calculados por agregación en la base."
        actions={
          <ReportExportButtons
            filename={`informe-financiero-${desde}_${hasta}`}
            rows={exportRows}
          />
        }
      />

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <DateRangeFilter from={desde} to={hasta} action="/informes/financiero" />
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard href={`/pagos?desde=${desde}&hasta=${hasta}`} label="Ingresos" value={<MoneyDisplay value={ingresos} />} />
        <StatCard href={`/gastos?desde=${desde}&hasta=${hasta}`} label="Egresos" value={<MoneyDisplay value={egresos} />} />
        <StatCard href={`/informes/financiero?desde=${desde}&hasta=${hasta}`} label="Resultado" value={<MoneyDisplay value={resultado} />} />
        <StatCard href="/deudores" label="Deuda generada" value={<MoneyDisplay value={deudaPeriodo} emphasize />} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <BarCompareChart points={barPoints.length ? barPoints : [{ label: '—', income: 0, expense: 0 }]} />
        <PieChart slices={pieSlices.length ? pieSlices : [{ label: 'Sin datos', value: 1 }]} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DataTable
          title="Ingresos por procedimiento"
          rows={byProcedure.map((r) => ({
            name: r.name,
            value: toNumber(r.total as string | number),
          }))}
        />
        <DataTable
          title="Ingresos por doctor"
          rows={byDoctor.map((r) => ({
            name: r.name,
            value: toNumber(r.total as string | number),
          }))}
        />
        <DataTable
          title="Egresos por categoría"
          rows={byExpenseCat.map((r) => ({
            name: r.name,
            value: toNumber(r.total as string | number),
          }))}
        />
      </div>
    </div>
  )
}

function DataTable({
  title,
  rows,
}: {
  title: string
  rows: Array<{ name: string; value: number }>
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">{title}</div>
      <table className="min-w-full text-left text-sm">
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-slate-500">Sin datos en el período.</td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.name} className="border-t border-slate-100">
                <td className="px-4 py-2">{r.name}</td>
                <td className="px-4 py-2 text-right">
                  <MoneyDisplay value={r.value} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
