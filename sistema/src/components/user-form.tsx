'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Role } from '@prisma/client'
import { ROLE_LABELS } from '@/lib/roles'
import {
  adminSetUserPassword,
  createUser,
  deactivateUser,
  updateUser,
} from '@/app/actions/users'
import { ConfirmDialog } from './confirm-dialog'

const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200'

type UserFormValues = {
  id?: string
  name: string
  email: string
  role: Role
  phone?: string | null
  address?: string | null
  specialty?: string | null
  licenseId?: string | null
  isActive: boolean
}

type Props = {
  mode: 'create' | 'edit'
  initial?: UserFormValues
}

export function UserForm({ mode, initial }: Props) {
  const router = useRouter()
  const [name, setName] = useState(initial?.name ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [role, setRole] = useState<Role>(initial?.role ?? 'ASSISTANT')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [address, setAddress] = useState(initial?.address ?? '')
  const [specialty, setSpecialty] = useState(initial?.specialty ?? '')
  const [licenseId, setLicenseId] = useState(initial?.licenseId ?? '')
  const [isActive, setIsActive] = useState(initial?.isActive ?? true)
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setOk(null)
    try {
      if (mode === 'create') {
        await createUser({
          name,
          email,
          role,
          phone,
          address,
          specialty,
          licenseId,
          isActive,
          password,
        })
        router.push('/usuarios')
        router.refresh()
      } else if (initial?.id) {
        await updateUser({
          id: initial.id,
          name,
          email,
          role,
          phone,
          address,
          specialty,
          licenseId,
          isActive,
        })
        setOk('Usuario actualizado.')
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  async function onChangePassword() {
    if (!initial?.id || newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await adminSetUserPassword({ userId: initial.id, newPassword })
      setNewPassword('')
      setOk('Contraseña actualizada.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  async function onDeactivate() {
    if (!initial?.id) return
    setBusy(true)
    setError(null)
    try {
      await deactivateUser(initial.id)
      setConfirmDeactivate(false)
      router.push('/usuarios')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo desactivar.')
      setBusy(false)
    }
  }

  return (
    <>
      <form
        onSubmit={onSubmit}
        className="grid max-w-2xl gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <Field label="Nombre" htmlFor="name">
          <input
            id="name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Rol" htmlFor="role">
          <select
            id="role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className={inputClass}
          >
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Teléfono" htmlFor="phone">
          <input
            id="phone"
            name="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Domicilio" htmlFor="address">
          <input
            id="address"
            name="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className={inputClass}
          />
        </Field>
        {role === 'DOCTOR' && (
          <>
            <Field label="Especialidad" htmlFor="specialty">
              <input
                id="specialty"
                name="specialty"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Matrícula" htmlFor="licenseId">
              <input
                id="licenseId"
                name="licenseId"
                value={licenseId}
                onChange={(e) => setLicenseId(e.target.value)}
                className={inputClass}
              />
            </Field>
          </>
        )}
        {mode === 'create' && (
          <Field label="Contraseña inicial" htmlFor="password">
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-800">
          <input
            id="isActive"
            name="isActive"
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Usuario activo
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{ok}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={() => router.push('/usuarios')}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
          >
            Volver
          </button>
        </div>
      </form>

      {mode === 'edit' && initial?.id && (
        <div className="mt-6 grid max-w-2xl gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Cambiar contraseña</h2>
            <p className="mt-1 text-sm text-slate-600">
              Definí una contraseña nueva para este usuario. El campo arranca vacío a propósito.
            </p>
            <div className="mt-4 flex flex-wrap items-end gap-2">
              <div className="grid min-w-[220px] flex-1 gap-1">
                <label htmlFor="newPassword" className="text-sm font-medium">
                  Nueva contraseña
                </label>
                <input
                  id="newPassword"
                  name="newPassword"
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onChangePassword()}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
              >
                Actualizar contraseña
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <h2 className="text-base font-semibold text-red-900">Desactivar usuario</h2>
            <p className="mt-1 text-sm text-red-800">
              Los usuarios no se borran: se desactivan y dejan de poder ingresar.
            </p>
            <button
              type="button"
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
              onClick={() => setConfirmDeactivate(true)}
            >
              Desactivar a {initial.name}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeactivate}
        title="Desactivar usuario"
        description={`Vas a desactivar a ${initial?.name ?? 'este usuario'} (${initial?.email ?? ''}). No podrá ingresar al sistema.`}
        confirmLabel="Desactivar"
        danger
        busy={busy}
        onCancel={() => setConfirmDeactivate(false)}
        onConfirm={() => void onDeactivate()}
      />
    </>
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
