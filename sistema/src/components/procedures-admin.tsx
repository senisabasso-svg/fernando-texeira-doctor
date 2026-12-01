'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  createProcedure,
  deactivateProcedure,
  updateProcedure,
} from '@/app/actions/procedures'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { MoneyDisplay } from './money-display'
import { MoneyInput } from './money-input'
import { toNumber } from '@/lib/money'

type Procedure = {
  id: number
  name: string
  description: string | null
  price: unknown
  isActive: boolean
  itemsCount: number
}

export function ProceduresAdmin({
  procedures,
  canManage = true,
}: {
  procedures: Procedure[]
  canManage?: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState<Procedure | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState(0)
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deactivateTarget, setDeactivateTarget] = useState<Procedure | null>(null)

  function openCreate() {
    setCreating(true)
    setEditing(null)
    setName('')
    setDescription('')
    setPrice(0)
    setIsActive(true)
    setError(null)
  }

  function openEdit(p: Procedure) {
    setEditing(p)
    setCreating(false)
    setName(p.name)
    setDescription(p.description ?? '')
    setPrice(toNumber(p.price as string | number))
    setIsActive(p.isActive)
    setError(null)
  }

  async function onSave() {
    setBusy(true)
    setError(null)
    try {
      if (creating) {
        await createProcedure({ name, description, price, isActive })
      } else if (editing) {
        await updateProcedure(editing.id, { name, description, price, isActive })
      }
      setCreating(false)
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
      await deactivateProcedure(deactivateTarget.id)
      setDeactivateTarget(null)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {canManage && (
      <div className="mb-4">
        <button
          type="button"
          onClick={openCreate}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Nuevo procedimiento
        </button>
      </div>
      )}

      {canManage && (creating || editing) && (
        <div className="mb-4 grid max-w-2xl gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold">{creating ? 'Nuevo' : 'Editar'} procedimiento</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <MoneyInput value={price} onChange={setPrice} />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Activo
          </label>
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
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {procedures.length === 0 ? (
        <EmptyState
          title="Sin procedimientos"
          description="Cargá la lista de precios para usarlos al registrar cobros."
          action={
            canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Nuevo procedimiento
            </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Procedimiento</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3">Precio</th>
                <th className="px-4 py-3">Activo</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {procedures.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  <td className="px-4 py-3 text-slate-600">{p.description ?? '—'}</td>
                  <td className="px-4 py-3">
                    <MoneyDisplay value={p.price as string | number} />
                  </td>
                  <td className="px-4 py-3">
                    {p.isActive ? 'Sí' : 'No'}
                  </td>
                  <td className="px-4 py-3">
                    {canManage ? (
                    <div className="flex gap-3 text-xs font-medium">
                      <button
                        type="button"
                        className="text-teal-700 hover:underline"
                        onClick={() => openEdit(p)}
                      >
                        Editar
                      </button>
                      {p.isActive && (
                        <button
                          type="button"
                          className="text-red-700 hover:underline"
                          onClick={() => setDeactivateTarget(p)}
                        >
                          Desactivar
                        </button>
                      )}
                    </div>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={!!deactivateTarget}
        title="Desactivar procedimiento"
        description={`Vas a desactivar «${deactivateTarget?.name ?? ''}». Los procedimientos con cobros asociados no se borran.`}
        confirmLabel="Desactivar"
        danger
        busy={busy}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => void onDeactivate()}
      />
    </>
  )
}
