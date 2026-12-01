import { prisma } from './prisma'

export async function getSettings() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })
  if (!settings) {
    return prisma.settings.create({
      data: {
        id: 1,
        clinicName: 'Consultorio odontológico',
      },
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
