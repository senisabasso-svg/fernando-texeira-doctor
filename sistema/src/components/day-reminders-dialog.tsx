'use client'

import { MessageCircle, X } from 'lucide-react'
import type { AppointmentStatus } from '@prisma/client'
import { WhatsAppButton } from '@/components/whatsapp-button'
import {
  appointmentTimeLabel,
  buildAppointmentReminderMessage,
  isReminderCandidate,
} from '@/lib/appointment-reminder'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'

export type DayReminderRow = {
  id: number
  startsAt: string
  status: AppointmentStatus
  patient: {
    id: number
    firstName: string
    lastName: string
    phone: string | null
  }
}

type Props = {
  open: boolean
  onClose: () => void
  date: string
  dateLabel: string
  rows: DayReminderRow[]
}

export function DayRemindersDialog({ open, onClose, date, dateLabel, rows }: Props) {
  if (!open) return null

  const candidates = rows.filter((r) => isReminderCandidate(r.status))
  const withPhone = candidates.filter((r) => Boolean(r.patient.phone?.trim()))
  const withoutPhone = candidates.filter((r) => !r.patient.phone?.trim())

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-reminders-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2 id="day-reminders-title" className="text-base font-semibold text-slate-900">
              Recordatorios WhatsApp
            </h2>
            <p className="mt-0.5 text-sm capitalize text-slate-500">{dateLabel}</p>
            <p className="mt-1 text-xs text-slate-500">
              {withPhone.length} con teléfono
              {withoutPhone.length > 0 ? ` · ${withoutPhone.length} sin teléfono` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {candidates.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500">
              No hay turnos agendados o confirmados para avisar en este día.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {candidates.map((row) => {
                const time = appointmentTimeLabel(row.startsAt)
                const message = buildAppointmentReminderMessage({
                  firstName: row.patient.firstName,
                  dateIsoYmd: date,
                  startsAtIso: row.startsAt,
                })
                const name = `${row.patient.lastName}, ${row.patient.firstName}`

                return (
                  <li
                    key={row.id}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{name}</p>
                      <p className="text-xs text-slate-500">
                        {time} · {APPOINTMENT_STATUS_LABELS[row.status]}
                        {row.patient.phone ? ` · ${row.patient.phone}` : ''}
                      </p>
                    </div>
                    <WhatsAppButton
                      phone={row.patient.phone}
                      message={message}
                      label="Avisar"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100 px-4 py-3">
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
            Cada “Avisar” abre WhatsApp con el texto listo. Lo mandás vos desde el celular o la PC.
          </p>
        </div>
      </div>
    </div>
  )
}
