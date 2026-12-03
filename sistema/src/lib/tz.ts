import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'
import { addDays, addMinutes, startOfDay, startOfMonth, startOfWeek, endOfMonth, endOfWeek } from 'date-fns'
import { es } from 'date-fns/locale'

export const CLINIC_TZ = 'America/Montevideo'

export function nowInClinic() {
  return toZonedTime(new Date(), CLINIC_TZ)
}

/** Fecha/hora legible en español (Salto). */
export function formatClinicEs(date: Date, pattern: string) {
  return formatInTimeZone(date, CLINIC_TZ, pattern, { locale: es })
}

export function clinicDayBounds(date: Date) {
  const local = toZonedTime(date, CLINIC_TZ)
  const startLocal = startOfDay(local)
  const endLocal = addDays(startLocal, 1)
  return {
    start: fromZonedTime(startLocal, CLINIC_TZ),
    end: fromZonedTime(endLocal, CLINIC_TZ),
  }
}

export function clinicWeekBounds(date: Date) {
  const local = toZonedTime(date, CLINIC_TZ)
  const startLocal = startOfWeek(local, { weekStartsOn: 1 })
  const endLocal = addDays(endOfWeek(local, { weekStartsOn: 1 }), 1)
  return {
    start: fromZonedTime(startLocal, CLINIC_TZ),
    end: fromZonedTime(endLocal, CLINIC_TZ),
  }
}

export function clinicMonthBounds(date: Date) {
  const local = toZonedTime(date, CLINIC_TZ)
  const startLocal = startOfWeek(startOfMonth(local), { weekStartsOn: 1 })
  const endLocal = addDays(endOfWeek(endOfMonth(local), { weekStartsOn: 1 }), 1)
  return {
    start: fromZonedTime(startLocal, CLINIC_TZ),
    end: fromZonedTime(endLocal, CLINIC_TZ),
  }
}

export function formatClinic(date: Date, pattern: string) {
  return formatInTimeZone(date, CLINIC_TZ, pattern)
}

export function combineClinicDateTime(dateStr: string, timeStr: string): Date {
  return fromZonedTime(`${dateStr}T${timeStr}:00`, CLINIC_TZ)
}

/**
 * Ancla un YYYY-MM-DD de clínica a un instante seguro (mediodía Salto).
 * Evita el bug de parseISO('YYYY-MM-DD') = medianoche UTC → día anterior en UY.
 */
export function clinicDateAnchor(dateStr: string): Date {
  return combineClinicDateTime(dateStr, '12:00')
}

/** “Hoy” civil en Salto (YYYY-MM-DD), desde el instante real UTC. */
export function clinicTodayIso(now: Date = new Date()) {
  return clinicDateInput(now)
}

export function clinicDateInput(date: Date) {
  return formatInTimeZone(date, CLINIC_TZ, 'yyyy-MM-dd')
}

export function clinicTimeInput(date: Date) {
  return formatInTimeZone(date, CLINIC_TZ, 'HH:mm')
}

export function addClinicMinutes(date: Date, minutes: number) {
  return addMinutes(date, minutes)
}

/** Bloque de reloj para inyectar al modelo (evita inventar día de la semana). */
export function clinicClockContext() {
  const now = new Date()
  return {
    todayIso: clinicDateInput(now),
    timeNow: clinicTimeInput(now),
    todayLabel: formatClinicEs(now, "EEEE d 'de' MMMM 'de' yyyy"),
    nowLabel: formatClinicEs(now, "EEEE d 'de' MMMM 'de' yyyy, HH:mm 'hs'"),
    timezone: CLINIC_TZ,
  }
}
