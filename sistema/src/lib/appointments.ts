import type { AppointmentStatus } from '@prisma/client'

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: 'Agendado',
  CONFIRMED: 'Confirmado',
  ATTENDED: 'Atendido',
  NO_SHOW: 'No asistió',
  CANCELLED: 'Cancelado',
  UNREGISTERED: 'Sin registrar',
}

export const APPOINTMENT_STATUS_STYLES: Record<AppointmentStatus, string> = {
  SCHEDULED: 'bg-sky-50 text-sky-800',
  CONFIRMED: 'bg-indigo-50 text-indigo-800',
  ATTENDED: 'bg-emerald-50 text-emerald-800',
  NO_SHOW: 'bg-amber-50 text-amber-800',
  CANCELLED: 'bg-slate-100 text-slate-600 line-through',
  UNREGISTERED: 'bg-orange-50 text-orange-800',
}
