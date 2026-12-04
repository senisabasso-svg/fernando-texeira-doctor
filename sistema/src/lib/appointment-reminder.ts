import type { AppointmentStatus } from '@prisma/client'
import { addDays } from 'date-fns'
import {
  CLINIC_TZ,
  clinicDateAnchor,
  clinicDateInput,
  clinicTodayIso,
  formatClinicEs,
} from '@/lib/tz'

/** Estados a los que tiene sentido mandar recordatorio. */
export const REMINDER_STATUSES: AppointmentStatus[] = ['SCHEDULED', 'CONFIRMED']

export function isReminderCandidate(status: AppointmentStatus) {
  return REMINDER_STATUSES.includes(status)
}

/** Hora local del consultorio HH:mm. */
export function appointmentTimeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: CLINIC_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

/**
 * Texto relativo al día del turno vs “hoy” en Salto.
 * Ej: "hoy", "mañana", "el lunes 8 de diciembre"
 */
export function appointmentDayPhrase(dateIsoYmd: string, now = new Date()) {
  const today = clinicTodayIso(now)
  if (dateIsoYmd === today) return 'hoy'

  const tomorrowIso = clinicDateInput(addDays(clinicDateAnchor(today), 1))
  if (dateIsoYmd === tomorrowIso) return 'mañana'

  return `el ${formatClinicEs(clinicDateAnchor(dateIsoYmd), "EEEE d 'de' MMMM")}`
}

export function buildAppointmentReminderMessage(input: {
  firstName: string
  dateIsoYmd: string
  startsAtIso: string
}) {
  const name = input.firstName.trim() || 'hola'
  const when = appointmentDayPhrase(input.dateIsoYmd)
  const time = appointmentTimeLabel(input.startsAtIso)
  return `Hola ${name}, te recordamos tu turno ${when} a las ${time} en el consultorio. ¡Te esperamos!`
}
