import { differenceInYears, format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

export function calcAge(birthDate: Date | string | null | undefined): number | null {
  if (!birthDate) return null
  const d = typeof birthDate === 'string' ? parseISO(birthDate) : birthDate
  if (Number.isNaN(d.getTime())) return null
  const age = differenceInYears(new Date(), d)
  // TR-02: no mostrar edades negativas por fechas futuras
  if (age < 0) return null
  return age
}

export function formatDate(value: Date | string | null | undefined, pattern = 'dd/MM/yyyy'): string {
  if (!value) return '—'
  const d = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  return format(d, pattern, { locale: es })
}

export function formatDateTime(value: Date | string | null | undefined): string {
  return formatDate(value, "dd/MM/yyyy HH:mm")
}

export function toDateInputValue(value: Date | string | null | undefined): string {
  if (!value) return ''
  const d = typeof value === 'string' ? parseISO(value) : value
  if (Number.isNaN(d.getTime())) return ''
  return format(d, 'yyyy-MM-dd')
}
