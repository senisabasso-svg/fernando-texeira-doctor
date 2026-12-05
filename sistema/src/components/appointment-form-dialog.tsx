'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { AppointmentStatus } from '@prisma/client'
import {
  createAppointment,
  softDeleteAppointment,
  updateAppointment,
  type OverlapInfo,
} from '@/app/actions/appointments'
import { listAppointmentMediaAction } from '@/app/actions/patient-media'
import { PatientCombobox, type PatientOption } from './patient-combobox'
import { ConfirmDialog } from './confirm-dialog'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'
import { stripMigrationNotes } from '@/lib/migration-notes'

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200'

export type CalendarAppointment = {
  id: number
  patientId: number
  doctorId: string
  categoryId: number | null
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  isImportant: boolean
  notes: string | null
  patient: { id: number; firstName: string; lastName: string; documentId: string | null; phone: string | null; doctorId: string }
  category: { id: number; name: string; color: string } | null
  doctor: { id: string; name: string }
}

type Doctor = { id: string; name: string }
type Category = { id: number; name: string; color: string; isActive: boolean }

type Props = {
  open: boolean
  mode: 'create' | 'edit'
  doctors: Doctor[]
  categories: Category[]
  defaultSlotMinutes: number
  initial?: Partial<{
    date: string
    startTime: string
    endTime: string
    patient: PatientOption | null
    doctorId: string
    appointment: CalendarAppointment
  }>
  onClose: () => void
  onSaved: () => void
}

function addMinutesToTime(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + minutes
  const nh = Math.floor(((total % (24 * 60)) + 24 * 60) % (24 * 60) / 60)
  const nm = ((total % (24 * 60)) + 24 * 60) % (24 * 60) % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

export function AppointmentFormDialog({
  open,
  mode,
  doctors,
  categories,
  defaultSlotMinutes,
  initial,
  onClose,
  onSaved,
}: Props) {
  const appointment = initial?.appointment
  const [patient, setPatient] = useState<PatientOption | null>(null)
  const [doctorId, setDoctorId] = useState('')
  const [categoryId, setCategoryId] = useState<number | ''>('')
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('09:30')
  const [status, setStatus] = useState<AppointmentStatus>('SCHEDULED')
  const [isImportant, setIsImportant] = useState(false)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [overlap, setOverlap] = useState<OverlapInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [forceOverlap, setForceOverlap] = useState(false)
  const [media, setMedia] = useState<
    Array<{ id: string; caption: string | null; source: string; createdAt: Date | string }>
  >([])

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive || c.id === appointment?.categoryId),
    [categories, appointment?.categoryId],
  )

  useEffect(() => {
    if (!open || mode !== 'edit' || !appointment) {
      setMedia([])
      return
    }
    let cancelled = false
    listAppointmentMediaAction(appointment.id, appointment.patientId)
      .then((rows) => {
        if (!cancelled) setMedia(rows)
      })
      .catch(() => {
        if (!cancelled) setMedia([])
      })
    return () => {
      cancelled = true
    }
  }, [open, mode, appointment])

  useEffect(() => {
    if (!open) return
    if (mode === 'edit' && appointment) {
      const start = new Date(appointment.startsAt)
      const end = new Date(appointment.endsAt)
      const dateStr = start.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
      const startStr = start.toLocaleTimeString('en-GB', {
        timeZone: 'America/Montevideo',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      const endStr = end.toLocaleTimeString('en-GB', {
        timeZone: 'America/Montevideo',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      setPatient(appointment.patient)
      setDoctorId(appointment.doctorId)
      setCategoryId(appointment.categoryId ?? '')
      setDate(dateStr)
      setStartTime(startStr)
      setEndTime(endStr)
      setStatus(appointment.status)
      setIsImportant(appointment.isImportant)
      setNotes(stripMigrationNotes(appointment.notes) ?? '')
    } else {
      setPatient(initial?.patient ?? null)
      setDoctorId(initial?.doctorId || initial?.patient?.doctorId || doctors[0]?.id || '')
      setCategoryId('')
      setDate(initial?.date ?? '')
      setStartTime(initial?.startTime ?? '09:00')
      setEndTime(
        initial?.endTime ??
          addMinutesToTime(initial?.startTime ?? '09:00', defaultSlotMinutes),
      )
      setStatus('SCHEDULED')
      setIsImportant(false)
      setNotes('')
    }
    setError(null)
    setWarnings([])
    setOverlap(null)
    setForceOverlap(false)
  }, [open, mode, appointment, initial, doctors, defaultSlotMinutes])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDelete) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, confirmDelete])

  if (!open) return null

  async function persist(force = false) {
    if (!patient) {
      setError('Seleccioná un paciente.')
      return
    }
    setBusy(true)
    setError(null)
    setOverlap(null)
    try {
      const payload = {
        patientId: patient.id,
        doctorId,
        categoryId: categoryId === '' ? null : Number(categoryId),
        date,
        startTime,
        endTime,
        status: mode === 'edit' ? status : 'SCHEDULED' as const,
        isImportant,
        notes,
        forceOverlap: force || forceOverlap,
      }
      const result =
        mode === 'create'
          ? await createAppointment(payload)
          : await updateAppointment(appointment!.id, payload)

      if (!result.ok && result.overlap) {
        setOverlap(result.overlap)
        setBusy(false)
        return
      }
      if (result.ok) {
        setWarnings(result.warnings)
        onSaved()
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!appointment) return
    setBusy(true)
    try {
      await softDeleteAppointment(appointment.id)
      setConfirmDelete(false)
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.')
      setBusy(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
        <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-slate-900">
            {mode === 'create' ? 'Nuevo turno' : 'Detalle del turno'}
          </h2>

          <form
            className="mt-4 grid gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void persist(false)
            }}
          >
            <div className="grid gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">Paciente</span>
                {patient?.id ? (
                  <Link
                    href={`/pacientes/${patient.id}/historia`}
                    className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Historia clínica
                  </Link>
                ) : null}
              </div>
              <PatientCombobox
                value={patient}
                onChange={(p) => {
                  setPatient(p)
                  if (p?.doctorId) setDoctorId(p.doctorId)
                }}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Doctor</span>
                <select
                  required
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className={inputClass}
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Categoría</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')}
                  className={inputClass}
                >
                  <option value="">Sin categoría</option>
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="grid gap-1.5 text-sm sm:col-span-1">
                <span className="font-medium">Fecha</span>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Inicio</span>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value)
                    setEndTime(addMinutesToTime(e.target.value, defaultSlotMinutes))
                  }}
                  className={inputClass}
                />
              </label>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Fin</span>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            {mode === 'edit' && (
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Estado</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                  className={inputClass}
                >
                  {(Object.keys(APPOINTMENT_STATUS_LABELS) as AppointmentStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {APPOINTMENT_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isImportant}
                onChange={(e) => setIsImportant(e.target.checked)}
              />
              Importante
            </label>

            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Notas</span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
              />
            </label>

            {mode === 'edit' && media.length > 0 && (
              <div className="grid gap-2">
                <span className="text-sm font-medium">Fotos del paciente (WhatsApp)</span>
                <div className="flex flex-wrap gap-2">
                  {media.map((m) => (
                    <a
                      key={m.id}
                      href={`/api/patient-media/${m.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-lg border border-slate-200"
                      title={m.caption || 'Foto'}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/patient-media/${m.id}`}
                        alt={m.caption || 'Foto'}
                        className="h-20 w-20 object-cover"
                      />
                    </a>
                  ))}
                </div>
                {appointment?.patientId && (
                  <a
                    href={`/pacientes/${appointment.patientId}/fotos`}
                    className="text-xs font-medium text-teal-700 hover:underline"
                  >
                    Ver todas en la ficha
                  </a>
                )}
              </div>
            )}

            {warnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            {overlap && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-950">
                <p className="font-semibold">Solapa con otro turno</p>
                <p className="mt-1">{overlap.label}</p>
                {overlap.nearestSlot && (
                  <p className="mt-1">
                    Hueco libre cercano:{' '}
                    <button
                      type="button"
                      className="font-semibold text-teal-800 underline"
                      onClick={() => {
                        setDate(overlap.nearestSlot!.date)
                        setStartTime(overlap.nearestSlot!.startTime)
                        setEndTime(overlap.nearestSlot!.endTime)
                        setOverlap(null)
                      }}
                    >
                      {overlap.nearestSlot.date} {overlap.nearestSlot.startTime}–
                      {overlap.nearestSlot.endTime}
                    </button>
                  </p>
                )}
                <label className="mt-3 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={forceOverlap}
                    onChange={(e) => setForceOverlap(e.target.checked)}
                  />
                  Forzar igual (confirmación explícita)
                </label>
                {forceOverlap && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void persist(true)}
                    className="mt-2 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Guardar forzando solapamiento
                  </button>
                )}
              </div>
            )}

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <div className="mt-2 flex flex-wrap justify-between gap-2">
              <div>
                {mode === 'edit' && appointment && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-500"
                  >
                    Eliminar
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar turno"
        description={
          appointment
            ? `Vas a eliminar el turno de ${appointment.patient.lastName}, ${appointment.patient.firstName} el ${date} de ${startTime} a ${endTime}.`
            : 'Vas a eliminar este turno.'
        }
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void onDelete()}
      />
    </>
  )
}
