'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import type { AppointmentStatus } from '@prisma/client'
import { updateAppointmentStatus } from '@/app/actions/appointments'
import { WhatsAppButton } from './whatsapp-button'
import { StatusBadge } from './status-badge'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'

export type DayRow = {
  id: number
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  notes: string | null
  category: { name: string; color: string } | null
  patient: {
    id: number
    firstName: string
    lastName: string
    phone: string | null
  }
  doctor: { name: string }
}

type Props = {
  rows: DayRow[]
  dateLabel: string
  doctors: Array<{ id: string; name: string }>
  doctorId?: string
  date: string
}

export function AgendaDayClient({ rows, dateLabel, doctors, doctorId, date }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [busyId, setBusyId] = useState<number | null>(null)

  async function setStatus(id: number, status: AppointmentStatus) {
    setBusyId(id)
    try {
      await updateAppointmentStatus(id, status)
      startTransition(() => router.refresh())
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <a
          href={`/agenda/dia?fecha=${todayStr()}${doctorId ? `&doctorId=${doctorId}` : ''}`}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          Hoy
        </a>
        <a
          href={`/agenda/dia?fecha=${shiftDate(todayStr(), 1)}${doctorId ? `&doctorId=${doctorId}` : ''}`}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          Mañana
        </a>
        <form method="get" action="/agenda/dia" className="flex items-center gap-2">
          <input
            type="date"
            name="fecha"
            defaultValue={date}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <select
            name="doctorId"
            defaultValue={doctorId ?? ''}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            <option value="">Todos los doctores</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white"
          >
            Ver
          </button>
        </form>
        <button
          type="button"
          onClick={() => window.print()}
          className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
        >
          Imprimir
        </button>
      </div>

      <h2 className="mb-3 text-lg font-semibold capitalize text-slate-900 print:mb-4">
        Agenda del día · {dateLabel}
        {pending && <span className="ml-2 text-xs font-normal text-slate-400">Actualizando…</span>}
      </h2>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 print:bg-white">
            <tr>
              <th className="px-3 py-2">Hora</th>
              <th className="px-3 py-2">Paciente</th>
              <th className="px-3 py-2">Teléfono</th>
              <th className="px-3 py-2">Categoría</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Notas</th>
              <th className="px-3 py-2 print:hidden">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-slate-500">
                  No hay turnos para esta fecha.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const start = new Date(row.startsAt).toLocaleTimeString('en-GB', {
                  timeZone: 'America/Montevideo',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })
                const end = new Date(row.endsAt).toLocaleTimeString('en-GB', {
                  timeZone: 'America/Montevideo',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                })
                return (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      {start}–{end}
                    </td>
                    <td className="px-3 py-2">
                      <a
                        href={`/pacientes/${row.patient.id}`}
                        className="font-medium text-teal-800 hover:underline print:text-black print:no-underline"
                      >
                        {row.patient.lastName}, {row.patient.firstName}
                      </a>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-1">
                        <span>{row.patient.phone ?? '—'}</span>
                        <span className="print:hidden">
                          <WhatsAppButton
                            phone={row.patient.phone}
                            message={`Hola ${row.patient.firstName}, te recordamos tu turno hoy a las ${start} en el consultorio.`}
                            label="WhatsApp"
                          />
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {row.category ? (
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full print:hidden"
                            style={{ backgroundColor: row.category.color }}
                          />
                          {row.category.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="max-w-[180px] truncate px-3 py-2 text-slate-600">
                      {row.notes ?? '—'}
                    </td>
                    <td className="px-3 py-2 print:hidden">
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          disabled={busyId === row.id || row.status === 'ATTENDED'}
                          onClick={() => void setStatus(row.id, 'ATTENDED')}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800 disabled:opacity-50"
                        >
                          Atendido
                        </button>
                        <button
                          type="button"
                          disabled={busyId === row.id || row.status === 'NO_SHOW'}
                          onClick={() => void setStatus(row.id, 'NO_SHOW')}
                          className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 disabled:opacity-50"
                        >
                          No asistió
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      <p className="sr-only">
        Estados posibles:{' '}
        {Object.values(APPOINTMENT_STATUS_LABELS).join(', ')}
      </p>
    </div>
  )
}

function todayStr() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
}

function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
