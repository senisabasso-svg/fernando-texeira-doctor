'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { DiscountType } from '@prisma/client'
import { updateSettings } from '@/app/actions/settings'
import { DEFAULT_WORK_HOURS_BY_DAY, type DayHours } from '@/lib/settings'

const DAY_OPTIONS = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
]

type Settings = {
  clinicName: string
  headline: string | null
  address: string | null
  phone: string | null
  email: string | null
  currencySymbol: string
  defaultDiscountType: DiscountType
  workDays: number[]
  workStartTime: string
  workEndTime: string
  defaultSlotMinutes: number
  workHoursByDay?: Record<string, DayHours> | null
}

function buildHours(
  workDays: number[],
  initial?: Record<string, DayHours> | null,
  fallbackStart = '10:00',
  fallbackEnd = '19:00',
): Record<string, DayHours> {
  const out: Record<string, DayHours> = {}
  for (const d of workDays) {
    const key = String(d)
    out[key] =
      initial?.[key] ??
      DEFAULT_WORK_HOURS_BY_DAY[key] ?? {
        start: fallbackStart,
        end: fallbackEnd,
      }
  }
  return out
}

export function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter()
  const [form, setForm] = useState({
    clinicName: initial.clinicName,
    headline: initial.headline ?? '',
    address: initial.address ?? '',
    phone: initial.phone ?? '',
    email: initial.email ?? '',
    currencySymbol: initial.currencySymbol,
    defaultDiscountType: initial.defaultDiscountType,
    workDays: initial.workDays,
    workStartTime: initial.workStartTime,
    workEndTime: initial.workEndTime,
    defaultSlotMinutes: initial.defaultSlotMinutes,
    workHoursByDay: buildHours(
      initial.workDays,
      initial.workHoursByDay as Record<string, DayHours> | null,
      initial.workStartTime,
      initial.workEndTime,
    ),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  function toggleDay(day: number) {
    setForm((prev) => {
      const workDays = prev.workDays.includes(day)
        ? prev.workDays.filter((d) => d !== day)
        : [...prev.workDays, day].sort((a, b) => a - b)
      return {
        ...prev,
        workDays,
        workHoursByDay: buildHours(workDays, prev.workHoursByDay, prev.workStartTime, prev.workEndTime),
      }
    })
  }

  function setDayHours(day: number, patch: Partial<DayHours>) {
    const key = String(day)
    setForm((prev) => ({
      ...prev,
      workHoursByDay: {
        ...prev.workHoursByDay,
        [key]: {
          start: prev.workHoursByDay[key]?.start ?? '10:00',
          end: prev.workHoursByDay[key]?.end ?? '19:00',
          ...patch,
        },
      },
    }))
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setOk(null)
    try {
      await updateSettings(form)
      setOk('Configuración guardada. El agente y la agenda usan estos horarios por día.')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200'

  return (
    <form onSubmit={onSubmit} className="grid max-w-3xl gap-6">
      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Datos del consultorio</h2>
        <Field label="Nombre">
          <input
            required
            value={form.clinicName}
            onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Titular / eslogan">
          <input
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Domicilio">
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className={inputClass}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Teléfono">
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Email">
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Facturación y agenda</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Símbolo de moneda">
            <input
              required
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field label="Tipo de descuento por defecto">
            <select
              value={form.defaultDiscountType}
              onChange={(e) =>
                setForm({ ...form, defaultDiscountType: e.target.value as DiscountType })
              }
              className={inputClass}
            >
              <option value="AMOUNT">Monto</option>
              <option value="PERCENTAGE">Porcentaje</option>
            </select>
          </Field>
          <Field label="Duración de turno (min)">
            <input
              type="number"
              min={5}
              max={240}
              required
              value={form.defaultSlotMinutes}
              onChange={(e) =>
                setForm({ ...form, defaultSlotMinutes: Number(e.target.value) || 30 })
              }
              className={inputClass}
            />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Días laborables</p>
          <div className="flex flex-wrap gap-2">
            {DAY_OPTIONS.map((d) => (
              <label
                key={d.value}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  form.workDays.includes(d.value)
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={form.workDays.includes(d.value)}
                  onChange={() => toggleDay(d.value)}
                />
                {d.label}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-2">
          <p className="mb-2 text-sm font-medium">Horario por día</p>
          <p className="mb-3 text-xs text-slate-500">
            Fuente de verdad para el agente y la disponibilidad. Ejemplo Texeira: L/V 10–16, M–J 14–19.
          </p>
          <div className="space-y-2">
            {form.workDays.map((day) => {
              const meta = DAY_OPTIONS.find((d) => d.value === day)
              const hours = form.workHoursByDay[String(day)] ?? { start: '10:00', end: '19:00' }
              return (
                <div
                  key={day}
                  className="grid grid-cols-[7rem_1fr_1fr] items-center gap-2 rounded-xl border border-slate-200 px-3 py-2"
                >
                  <span className="text-sm font-medium text-slate-800">{meta?.label ?? day}</span>
                  <input
                    type="time"
                    required
                    value={hours.start}
                    onChange={(e) => setDayHours(day, { start: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="time"
                    required
                    value={hours.end}
                    onChange={(e) => setDayHours(day, { end: e.target.value })}
                    className={inputClass}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{ok}</p>}

      <button
        type="submit"
        disabled={busy}
        className="w-fit rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Guardar configuración'}
      </button>
    </form>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium text-slate-800">{label}</span>
      {children}
    </label>
  )
}
