import { Suspense } from 'react'
import { CalendarDays, CircleDollarSign, Users, Wallet } from 'lucide-react'
import { endOfMonth, startOfMonth } from 'date-fns'
import { toZonedTime } from 'date-fns-tz'
import { requireSession } from '@/lib/auth-guards'
import { ROLE_LABELS, canAccessBilling, canAccessClinical } from '@/lib/roles'
import { PageHeader } from '@/components/page-header'
import { StatCard } from '@/components/stat-card'
import { CollapsiblePanel } from '@/components/collapsible-panel'
import { CalendarBoard } from '@/components/calendar-board'
import { prisma } from '@/lib/prisma'
import { getSettings } from '@/lib/settings'
import { getActiveDoctors } from '@/lib/patient-queries'
import {
  CLINIC_TZ,
  clinicDayBounds,
  clinicMonthBounds,
  clinicTodayIso,
  clinicWeekBounds,
  formatClinicEs,
} from '@/lib/tz'
import { listAppointmentsInRange, serializeAppointment } from '@/lib/appointment-queries'
import { formatMoney, toNumber } from '@/lib/money'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const session = await requireSession()
  const params = await searchParams
  const role = session.user.role
  // Usar instante UTC real: clinicDayBounds ya convierte a Salto.
  // Pasar nowInClinic() doblemente convertía el día (TR-04).
  const now = new Date()
  const todayStr = clinicTodayIso(now)
  const dayBounds = clinicDayBounds(now)
  const weekBounds = clinicWeekBounds(now)
  const monthLocal = toZonedTime(now, CLINIC_TZ)
  const monthStartLocal = startOfMonth(monthLocal)
  const monthEndLocal = endOfMonth(monthLocal)
  const monthRange = clinicMonthBounds(now)

  const [
    settings,
    doctors,
    categories,
    appointmentsToday,
    appointmentsWeek,
    patientsActive,
    paidThisMonth,
    debtAgg,
    monthAppointments,
  ] = await Promise.all([
    getSettings(),
    getActiveDoctors(),
    prisma.appointmentCategory.findMany({ orderBy: { name: 'asc' } }),
    canAccessClinical(role)
      ? prisma.appointment.count({
          where: {
            deletedAt: null,
            startsAt: { gte: dayBounds.start, lt: dayBounds.end },
            status: { not: 'CANCELLED' },
          },
        })
      : Promise.resolve(0),
    canAccessClinical(role)
      ? prisma.appointment.count({
          where: {
            deletedAt: null,
            startsAt: { gte: weekBounds.start, lt: weekBounds.end },
            status: { not: 'CANCELLED' },
          },
        })
      : Promise.resolve(0),
    canAccessClinical(role) && role !== 'LAB'
      ? prisma.patient.count({ where: { deletedAt: null } })
      : Promise.resolve(0),
    canAccessBilling(role)
      ? prisma.payment.aggregate({
          where: {
            deletedAt: null,
            issuedAt: { gte: monthRange.start, lt: monthRange.end },
          },
          _sum: { amountReceived: true },
        })
      : Promise.resolve({ _sum: { amountReceived: null } }),
    canAccessBilling(role)
      ? prisma.$queryRaw<Array<{ balance: unknown }>>`
          SELECT COALESCE(SUM(total - "amountReceived"), 0) AS balance
          FROM "Payment"
          WHERE "deletedAt" IS NULL
        `
      : Promise.resolve([{ balance: 0 }]),
    canAccessClinical(role)
      ? listAppointmentsInRange(monthRange)
      : Promise.resolve([]),
  ])

  const debtTotal = toNumber(debtAgg[0]?.balance as string | number)
  const monthPaid = toNumber(paidThisMonth._sum.amountReceived)

  return (
    <div className="min-w-0 max-w-full">
      <PageHeader
        title="Inicio"
        description={`Hola ${session.user.name} · ${ROLE_LABELS[session.user.role]}`}
      />

      {params.error === 'sin-permiso' && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No tenés permiso para esa sección.
        </div>
      )}

      <CollapsiblePanel storageKey="sistema.homeStatsOpen">
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {canAccessClinical(role) && (
            <StatCard
              href="/agenda/dia"
              label={`Turnos de hoy (${formatClinicEs(now, 'd/M')})`}
              value={appointmentsToday}
              icon={<CalendarDays className="h-4 w-4 text-teal-600" />}
            />
          )}
          {canAccessClinical(role) && (
            <StatCard
              href="/agenda?vista=week"
              label={`Turnos semana (${formatClinicEs(weekBounds.start, 'd/M')}–${formatClinicEs(new Date(weekBounds.end.getTime() - 1), 'd/M')})`}
              value={appointmentsWeek}
              icon={<CalendarDays className="h-4 w-4 text-slate-500" />}
            />
          )}
          {canAccessClinical(role) && role !== 'LAB' && (
            <StatCard
              href="/pacientes"
              label="Pacientes activos"
              value={patientsActive}
              icon={<Users className="h-4 w-4 text-slate-500" />}
            />
          )}
          {canAccessBilling(role) && monthPaid > 0 && (
            <StatCard
              href={`/pagos?desde=${monthStartLocal.toISOString().slice(0, 10)}&hasta=${monthEndLocal.toISOString().slice(0, 10)}`}
              label="Cobrado este mes"
              value={formatMoney(monthPaid, settings.currencySymbol)}
              icon={<CircleDollarSign className="h-4 w-4 text-emerald-600" />}
            />
          )}
          {canAccessBilling(role) && debtTotal > 0 && (
            <StatCard
              href="/deudores"
              label="Deuda pendiente"
              value={formatMoney(debtTotal, settings.currencySymbol)}
              icon={<Wallet className="h-4 w-4 text-amber-600" />}
            />
          )}
        </div>
      </CollapsiblePanel>

      {canAccessClinical(role) && (
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-slate-200" />}>
          <CalendarBoard
            compact
            initialDate={todayStr}
            initialView="month"
            appointments={monthAppointments.map(serializeAppointment)}
            doctors={doctors}
            categories={categories}
            workStartTime={settings.workStartTime}
            workEndTime={settings.workEndTime}
            defaultSlotMinutes={settings.defaultSlotMinutes}
            filters={{}}
          />
        </Suspense>
      )}
    </div>
  )
}
