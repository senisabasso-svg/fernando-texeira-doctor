'use client'

import { useEffect, useState } from 'react'
import {
  createAppointmentCategory,
  updateAppointmentCategory,
} from '@/app/actions/appointment-categories'
import { ColorPicker } from './color-picker'

type Category = {
  id: number
  name: string
  color: string
  isActive: boolean
}

type Props = {
  open: boolean
  mode: 'create' | 'edit'
  initial?: Category | null
  onClose: () => void
  onSaved: () => void
}

export function CategoryFormDialog({ open, mode, initial, onClose, onSaved }: Props) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#008080')
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? '')
    setColor(initial?.color ?? '#008080')
    setIsActive(initial?.isActive ?? true)
    setError(null)
  }, [open, initial])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'create') {
        await createAppointmentCategory({ name, color, isActive })
      } else if (initial) {
        await updateAppointmentCategory(initial.id, { name, color, isActive })
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {mode === 'create' ? 'Nueva categoría' : 'Editar categoría'}
        </h2>
        <div className="mt-4 grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="cat-name" className="text-sm font-medium">
              Nombre
            </label>
            <input
              id="cat-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Color</span>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Activa
          </label>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>
        <div className="mt-6 flex justify-end gap-2">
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
      </form>
    </div>
  )
}
