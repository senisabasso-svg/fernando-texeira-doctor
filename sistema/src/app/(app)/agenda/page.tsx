import { Suspense } from 'react'
import type { AppointmentStatus } from '@prisma/client'
import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { CalendarBoard, type CalendarView } from '@/components/calendar-board'
import { getActiveDoctors } from '@/lib/patient-queries'
import { getSettings } from '@/lib/settings'
import { prisma } from '@/lib/prisma'
import {
  clinicDayBounds,
  clinicMonthBounds,
  clinicWeekBounds,
  nowInClinic,
} from '@/lib/tz'
import { listAppointmentsInRange, serializeAppointment } from '@/lib/appointment-queries'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'
import { parseISO } from 'date-fns'

type Search = {
  fecha?: string
  vista?: string
  doctorId?: string
  categoryId?: string
  estado?: string
  nuevo?: string
  paciente?: string
}

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  await requirePathAccess('/agenda')
  const params = await searchParams
  const view = (['month', 'week', 'day', 'list'].includes(params.vista ?? '')
    ? params.vista
    : 'week') as CalendarView

  const dateStr =
    params.fecha ??
    nowInClinic().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
  const cursor = parseISO(dateStr)

  const range =
    view === 'month'
      ? clinicMonthBounds(cursor)
      : view === 'day'
        ? clinicDayBounds(cursor)
        : clinicWeekBounds(cursor)

  const doctorId = params.doctorId || undefined
  const categoryId = params.categoryId ? Number(params.categoryId) : undefined
  const status =
    params.estado && params.estado in APPOINTMENT_STATUS_LABELS
      ? (params.estado as AppointmentStatus)
      : undefined

  const [settings, doctors, categories, appointments, openPatient] = await Promise.all([
    getSettings(),
    getActiveDoctors(),
    prisma.appointmentCategory.findMany({ orderBy: { name: 'asc' } }),
    listAppointmentsInRange({
      start: range.start,
      end: range.end,
      doctorId,
      categoryId: Number.isFinite(categoryId) ? categoryId : undefined,
      status,
    }),
    params.paciente
      ? prisma.patient.findFirst({
          where: { id: Number(params.paciente), deletedAt: null },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            documentId: true,
            phone: true,
            doctorId: true,
          },
        })
      : Promise.resolve(null),
  ])

  return (
    <div>
      <PageHeader
        title="Calendario"
        description="Agenda del consultorio · colores por categoría · estados visuales."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-slate-200" />}>
        <CalendarBoard
          initialDate={dateStr}
          initialView={view}
          appointments={appointments.map(serializeAppointment)}
          doctors={doctors}
          categories={categories}
          workStartTime={settings.workStartTime}
          workEndTime={settings.workEndTime}
          defaultSlotMinutes={settings.defaultSlotMinutes}
          filters={{
            doctorId,
            categoryId: params.categoryId,
            status: params.estado,
          }}
          openCreate={
            params.nuevo === '1'
              ? {
                  date: dateStr,
                  patient: openPatient ?? undefined,
                }
              : undefined
          }
        />
      </Suspense>
    </div>
  )
}
