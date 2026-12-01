'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  createExpenseCategory,
  deactivateExpenseCategory,
  updateExpenseCategory,
} from '@/app/actions/expenses'
import { ConfirmDialog } from './confirm-dialog'

type Category = { id: number; name: string; isActive: boolean }

export function ExpenseCategoriesAdmin({ categories }: { categories: Category[] }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<Category | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Category | null>(null)

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await createExpenseCategory({ name, isActive: true })
      setName('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear.')
    } finally {
      setBusy(false)
    }
  }

  async function onUpdate() {
    if (!editing) return
    setBusy(true)
    setError(null)
    try {
      await updateExpenseCategory(editing.id, {
        name: editing.name,
        isActive: editing.isActive,
      })
      setEditing(null)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  async function onDeactivate() {
    if (!deactivateTarget) return
    setBusy(true)
    try {
      await deactivateExpenseCategory(deactivateTarget.id)
      setDeactivateTarget(null)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6">
      <form onSubmit={onCreate} className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nueva categoría"
          required
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
        >
          Agregar
        </button>
      </form>
      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Activa</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="px-4 py-3">
                  {editing?.id === c.id ? (
                    <input
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      className="rounded border border-slate-300 px-2 py-1 text-sm"
                    />
                  ) : (
                    c.name
                  )}
                </td>
                <td className="px-4 py-3">{c.isActive ? 'Sí' : 'No'}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-3 text-xs font-medium">
                    {editing?.id === c.id ? (
                      <button type="button" className="text-teal-700" onClick={() => void onUpdate()}>
                        Guardar
                      </button>
                    ) : (
                      <button type="button" className="text-teal-700" onClick={() => setEditing(c)}>
                        Editar
                      </button>
                    )}
                    {c.isActive && (
                      <button
                        type="button"
                        className="text-red-700"
                        onClick={() => setDeactivateTarget(c)}
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deactivateTarget}
        title="Desactivar categoría"
        description={`Vas a desactivar «${deactivateTarget?.name ?? ''}».`}
        confirmLabel="Desactivar"
        danger
        busy={busy}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => void onDeactivate()}
      />
    </div>
  )
}
