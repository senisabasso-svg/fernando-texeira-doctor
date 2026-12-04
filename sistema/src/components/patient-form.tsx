'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPatient, softDeletePatient, updatePatient } from '@/app/actions/patients'
import { ConfirmDialog } from './confirm-dialog'
import { toDateInputValue } from '@/lib/dates'

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200'

type DoctorOption = { id: string; name: string }

export type PatientFormValues = {
  id?: number
  firstName: string
  lastName: string
  documentId?: string | null
  birthDate?: Date | string | null
  phone?: string | null
  phoneLandline?: string | null
  email?: string | null
  address?: string | null
  doctorId: string
  occupation?: string | null
  consultReason?: string | null
  referralSource?: string | null
  notes?: string | null
  imageUrl?: string | null
}

type Props = {
  mode: 'create' | 'edit'
  doctors: DoctorOption[]
  initial?: PatientFormValues
}

export function PatientForm({ mode, doctors, initial }: Props) {
  const router = useRouter()
  const [firstName, setFirstName] = useState(initial?.firstName ?? '')
  const [lastName, setLastName] = useState(initial?.lastName ?? '')
  const [documentId, setDocumentId] = useState(initial?.documentId ?? '')
  const [birthDate, setBirthDate] = useState(toDateInputValue(initial?.birthDate))
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [phoneLandline, setPhoneLandline] = useState(initial?.phoneLandline ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [address, setAddress] = useState(initial?.address ?? '')
  const [doctorId, setDoctorId] = useState(initial?.doctorId ?? doctors[0]?.id ?? '')
  const [occupation, setOccupation] = useState(initial?.occupation ?? '')
  const [consultReason, setConsultReason] = useState(initial?.consultReason ?? '')
  const [referralSource, setReferralSource] = useState(initial?.referralSource ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function payload() {
    return {
      firstName,
      lastName,
      documentId,
      birthDate,
      phone,
      phoneLandline,
      email,
      address,
      doctorId,
      occupation,
      consultReason,
      referralSource,
      notes,
      imageUrl,
    }
  }

  async function save(andSchedule: boolean) {
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') {
        const created = await createPatient(payload())
        if ('error' in created) {
          setError(created.error)
          return
        }
        if (andSchedule) {
          router.push(`/agenda?nuevo=1&paciente=${created.id}`)
        } else {
          router.push(`/pacientes/${created.id}`)
        }
        router.refresh()
        return
      }
      if (!initial?.id) throw new Error('Paciente inválido.')
      const updated = await updatePatient(initial.id, payload())
      if ('error' in updated) {
        setError(updated.error)
        return
      }
      router.push(`/pacientes/${initial.id}`)
      router.refresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar.'
      setError(
        /Server Components|digest/i.test(msg)
          ? 'No se pudo guardar. Revisá los datos e intentá de nuevo.'
          : msg,
      )
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!initial?.id) return
    setBusy(true)
    setError(null)
    try {
      await softDeletePatient(initial.id)
      setConfirmDelete(false)
      router.push('/pacientes')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.')
      setBusy(false)
    }
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
        className="grid max-w-3xl gap-6"
      >
        <Section title="Identificación">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" htmlFor="firstName">
              <input
                id="firstName"
                required
                maxLength={80}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Apellido" htmlFor="lastName">
              <input
                id="lastName"
                required
                maxLength={80}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Cédula" htmlFor="documentId">
              <input
                id="documentId"
                inputMode="numeric"
                placeholder="Sin puntos ni guiones"
                maxLength={12}
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Fecha de nacimiento" htmlFor="birthDate">
              <input
                id="birthDate"
                type="date"
                max={new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <Section title="Contacto">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Celular" htmlFor="phone">
              <input
                id="phone"
                inputMode="tel"
                placeholder="09xxxxxxx"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Teléfono fijo" htmlFor="phoneLandline">
              <input
                id="phoneLandline"
                value={phoneLandline}
                onChange={(e) => setPhoneLandline(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Email" htmlFor="email">
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Domicilio" htmlFor="address">
              <input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <Section title="Consulta">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Doctor asignado" htmlFor="doctorId">
              <select
                id="doctorId"
                required
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className={inputClass}
              >
                {doctors.length === 0 && <option value="">Sin doctores activos</option>}
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ocupación" htmlFor="occupation">
              <input
                id="occupation"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Motivo de consulta" htmlFor="consultReason">
              <textarea
                id="consultReason"
                rows={3}
                value={consultReason}
                onChange={(e) => setConsultReason(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Cómo llegó al consultorio" htmlFor="referralSource">
              <input
                id="referralSource"
                value={referralSource}
                onChange={(e) => setReferralSource(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <Section title="Otros">
          <div className="grid gap-4">
            <Field label="URL de foto" htmlFor="imageUrl">
              <input
                id="imageUrl"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://…"
                className={inputClass}
              />
            </Field>
            <Field label="Notas" htmlFor="notes">
              <textarea
                id="notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy || !doctorId}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
          {mode === 'create' && (
            <button
              type="button"
              disabled={busy || !doctorId}
              onClick={() => void save(true)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              Guardar y agendar turno
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              router.push(mode === 'edit' && initial?.id ? `/pacientes/${initial.id}` : '/pacientes')
            }
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
          >
            Cancelar
          </button>
        </div>
      </form>

      {mode === 'edit' && initial?.id && (
        <div className="mt-8 max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6">
          <h2 className="text-base font-semibold text-red-900">Dar de baja</h2>
          <p className="mt-1 text-sm text-red-800">
            El paciente no se borra físicamente: queda inactivo y deja de aparecer en el listado.
          </p>
          <button
            type="button"
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
            onClick={() => setConfirmDelete(true)}
          >
            Dar de baja a {initial.lastName}, {initial.firstName}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Dar de baja paciente"
        description={`Vas a dar de baja a ${initial?.lastName ?? ''}, ${initial?.firstName ?? ''} (historia #${initial?.id ?? ''}).`}
        confirmLabel="Dar de baja"
        danger
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void onDelete()}
      />
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-800">
        {label}
      </label>
      {children}
    </div>
  )
}
