import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { AgendaDayClient } from '@/components/agenda-day-client'
import { getActiveDoctors } from '@/lib/patient-queries'
import { clinicDayBounds, nowInClinic } from '@/lib/tz'
import { listAppointmentsInRange } from '@/lib/appointment-queries'
import { parseISO, format } from 'date-fns'
import { es } from 'date-fns/locale'

export default async function AgendaDiaPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string; doctorId?: string }>
}) {
  await requirePathAccess('/agenda/dia')
  const params = await searchParams
  const dateStr =
    params.fecha ??
    nowInClinic().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
  const doctorId = params.doctorId || undefined
  const bounds = clinicDayBounds(parseISO(dateStr))
  const [doctors, appointments] = await Promise.all([
    getActiveDoctors(),
    listAppointmentsInRange({
      start: bounds.start,
      end: bounds.end,
      doctorId,
    }),
  ])

  const rows = appointments.map((a) => ({
    id: a.id,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    status: a.status,
    notes: a.notes,
    category: a.category,
    patient: a.patient,
    doctor: a.doctor,
  }))

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Agenda del día"
          description="Marcá asistencia al momento y imprimí la hoja de trabajo."
        />
      </div>
      <AgendaDayClient
        rows={rows}
        date={dateStr}
        dateLabel={format(parseISO(dateStr), "EEEE d 'de' MMMM yyyy", { locale: es })}
        doctors={doctors}
        doctorId={doctorId}
      />
    </div>
  )
}
