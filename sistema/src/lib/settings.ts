import { prisma } from './prisma'

export type DayHours = { start: string; end: string }

/** Horario real del consultorio Texeira (SoT por defecto). */
export const DEFAULT_WORK_HOURS_BY_DAY: Record<string, DayHours> = {
  '1': { start: '10:00', end: '16:00' }, // lun
  '2': { start: '14:00', end: '19:00' }, // mar
  '3': { start: '14:00', end: '19:00' }, // mié
  '4': { start: '14:00', end: '19:00' }, // jue
  '5': { start: '10:00', end: '16:00' }, // vie
}

export async function getSettings() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })
  if (!settings) {
    return prisma.settings.create({
      data: {
        id: 1,
        clinicName: 'Consultorio odontológico',
        workHoursByDay: DEFAULT_WORK_HOURS_BY_DAY,
      },
    })
  }
  if (settings.workHoursByDay == null) {
    return prisma.settings.update({
      where: { id: 1 },
      data: { workHoursByDay: DEFAULT_WORK_HOURS_BY_DAY },
    })
  }
  return settings
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function isWorkDay(workDays: number[], date: Date): boolean {
  // 0=domingo … 6=sábado (JS getDay). Settings usa 1=lunes … 7=domingo.
  const js = date.getDay()
  const iso = js === 0 ? 7 : js
  return workDays.includes(iso)
}

export function isoWeekdayFromDate(date: Date): number {
  const js = date.getDay()
  return js === 0 ? 7 : js
}

export function resolveDayHours(
  settings: {
    workStartTime: string
    workEndTime: string
    workHoursByDay?: unknown
  },
  date: Date,
): DayHours | null {
  const iso = String(isoWeekdayFromDate(date))
  const raw = settings.workHoursByDay
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const entry = (raw as Record<string, DayHours>)[iso]
    if (entry?.start && entry?.end) return entry
    // Día sin entrada en el mapa = cerrado
    if (Object.keys(raw as object).length > 0) return null
  }
  const fallback = DEFAULT_WORK_HOURS_BY_DAY[iso]
  if (fallback) return fallback
  return { start: settings.workStartTime, end: settings.workEndTime }
}
