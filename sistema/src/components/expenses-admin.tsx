'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createExpense, softDeleteExpense, updateExpense } from '@/app/actions/expenses'
import { ConfirmDialog } from './confirm-dialog'
import { MoneyInput } from './money-input'
import { MoneyDisplay } from './money-display'
import { toDateInputValue } from '@/lib/dates'
import { toNumber } from '@/lib/money'

type Category = { id: number; name: string; isActive: boolean }
type Expense = {
  id: number
  categoryId: number
  description: string | null
  amount: unknown
  incurredAt: Date | string
  category: { name: string }
}

export function ExpensesAdmin({
  expenses,
  categories,
}: {
  expenses: Expense[]
  categories: Category[]
}) {
  const router = useRouter()
  const activeCategories = categories.filter((c) => c.isActive)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [creating, setCreating] = useState(false)
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id ?? 0)
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState(0)
  const [incurredAt, setIncurredAt] = useState(
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null)

  function openCreate() {
    setCreating(true)
    setEditing(null)
    setCategoryId(activeCategories[0]?.id ?? 0)
    setDescription('')
    setAmount(0)
    setIncurredAt(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }))
    setError(null)
  }

  function openEdit(e: Expense) {
    setEditing(e)
    setCreating(false)
    setCategoryId(e.categoryId)
    setDescription(e.description ?? '')
    setAmount(toNumber(e.amount as string | number))
    setIncurredAt(toDateInputValue(e.incurredAt))
    setError(null)
  }

  async function onSave() {
    setBusy(true)
    setError(null)
    try {
      const payload = { categoryId, description, amount, incurredAt }
      if (creating) await createExpense(payload)
      else if (editing) await updateExpense(editing.id, payload)
      setCreating(false)
      setEditing(null)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await softDeleteExpense(deleteTarget.id)
      setDeleteTarget(null)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="mb-4">
        <button
          type="button"
          onClick={openCreate}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Nuevo gasto
        </button>
      </div>

      {(creating || editing) && (
        <div className="mb-4 grid max-w-2xl gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold">{creating ? 'Nuevo' : 'Editar'} gasto</h2>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <MoneyInput value={amount} onChange={setAmount} />
          <input
            type="date"
            value={incurredAt}
            onChange={(e) => setIncurredAt(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSave()}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false)
                setEditing(null)
              }}
              className="rounded-lg border px-3 py-2 text-sm"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3">Importe</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="px-4 py-3">{toDateInputValue(e.incurredAt)}</td>
                <td className="px-4 py-3">{e.category.name}</td>
                <td className="px-4 py-3">{e.description ?? '—'}</td>
                <td className="px-4 py-3">
                  <MoneyDisplay value={e.amount as string | number} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-3 text-xs font-medium">
                    <button type="button" className="text-teal-700 hover:underline" onClick={() => openEdit(e)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className="text-red-700 hover:underline"
                      onClick={() => setDeleteTarget(e)}
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eliminar gasto"
        description={`Vas a eliminar el gasto de ${deleteTarget?.category.name ?? ''} por $${toNumber(deleteTarget?.amount as string | number).toFixed(2)}.`}
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void onDelete()}
      />
    </>
  )
}
