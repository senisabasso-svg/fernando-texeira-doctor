'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { deactivateAppointmentCategory } from '@/app/actions/appointment-categories'
import { CategoryFormDialog } from './category-form-dialog'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'

type Category = {
  id: number
  name: string
  color: string
  isActive: boolean
  appointmentsCount: number
}

export function CategoriesAdmin({ categories }: { categories: Category[] }) {
  const router = useRouter()
  const [dialog, setDialog] = useState<{ mode: 'create' | 'edit'; initial?: Category } | null>(
    null,
  )
  const [deactivateId, setDeactivateId] = useState<Category | null>(null)
  const [busy, setBusy] = useState(false)

  async function onDeactivate() {
    if (!deactivateId) return
    setBusy(true)
    try {
      await deactivateAppointmentCategory(deactivateId.id)
      setDeactivateId(null)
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
          onClick={() => setDialog({ mode: 'create' })}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
        >
          Nueva categoría
        </button>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          title="Sin categorías"
          description="Creá la primera categoría para colorear los turnos en el calendario."
          action={
            <button
              type="button"
              onClick={() => setDialog({ mode: 'create' })}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Nueva categoría
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Nombre</th>
                <th className="px-4 py-3 font-semibold">Color</th>
                <th className="px-4 py-3 font-semibold">Activa</th>
                <th className="px-4 py-3 font-semibold">Turnos</th>
                <th className="px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{c.name}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="inline-block h-5 w-5 rounded-md border border-slate-200"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="font-mono text-xs text-slate-600">{c.color}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {c.isActive ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        Activa
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        Inactiva
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.appointmentsCount}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3 text-xs font-medium">
                      <button
                        type="button"
                        className="text-teal-700 hover:underline"
                        onClick={() => setDialog({ mode: 'edit', initial: c })}
                      >
                        Editar
                      </button>
                      {c.isActive && (
                        <button
                          type="button"
                          className="text-red-700 hover:underline"
                          onClick={() => setDeactivateId(c)}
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
      )}

      <CategoryFormDialog
        open={!!dialog}
        mode={dialog?.mode ?? 'create'}
        initial={dialog?.initial}
        onClose={() => setDialog(null)}
        onSaved={() => router.refresh()}
      />

      <ConfirmDialog
        open={!!deactivateId}
        title="Desactivar categoría"
        description={`Vas a desactivar «${deactivateId?.name ?? ''}». Las categorías con turnos asociados no se borran.`}
        confirmLabel="Desactivar"
        danger
        busy={busy}
        onCancel={() => setDeactivateId(null)}
        onConfirm={() => void onDeactivate()}
      />
    </>
  )
}
