'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  createClinicalNote,
  softDeleteClinicalNote,
  updateClinicalNote,
} from '@/app/actions/clinical-notes'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { VoiceDictationButton } from './voice-dictation-button'

export type ClinicalNoteRow = {
  id: number
  notedAt: string
  description: string
  imageUrl: string | null
  createdByName: string | null
}

type Props = {
  patientId: number
  notes: ClinicalNoteRow[]
}

function toInputDate(isoDate: string) {
  // isoDate: YYYY-MM-DD or full ISO
  return isoDate.slice(0, 10)
}

export function ClinicalNotesPanel({ patientId, notes }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [notedAt, setNotedAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [description, setDescription] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [detail, setDetail] = useState<ClinicalNoteRow | null>(null)

  function resetForm() {
    setEditingId(null)
    setNotedAt(new Date().toISOString().slice(0, 10))
    setDescription('')
    setImageUrl('')
    setShowForm(false)
    setError(null)
  }

  function startEdit(note: ClinicalNoteRow) {
    setEditingId(note.id)
    setNotedAt(toInputDate(note.notedAt))
    setDescription(note.description)
    setImageUrl(note.imageUrl || '')
    setShowForm(true)
    setDetail(null)
    setError(null)
  }

  function submit() {
    setError(null)
    startTransition(async () => {
      try {
        const payload = { notedAt, description, imageUrl }
        if (editingId) {
          await updateClinicalNote(patientId, editingId, payload)
        } else {
          await createClinicalNote(patientId, payload)
        }
        resetForm()
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      }
    })
  }

  function confirmDelete() {
    if (deleteId == null) return
    startTransition(async () => {
      try {
        await softDeleteClinicalNote(patientId, deleteId)
        setDeleteId(null)
        if (editingId === deleteId) resetForm()
        if (detail?.id === deleteId) setDetail(null)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo eliminar.')
        setDeleteId(null)
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Historia clínica</h2>
          <p className="text-sm text-slate-600">
            Entradas por fecha (notación libre, como en Fertex).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm()
            setShowForm(true)
          }}
          className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Añadir
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      {showForm && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900">
            {editingId ? 'Editar entrada' : 'Nueva entrada'}
          </h3>
          <div className="mt-3 grid gap-3">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Fecha</span>
              <input
                type="date"
                value={notedAt}
                onChange={(e) => setNotedAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="block text-sm">
              <div className="flex items-start justify-between gap-2">
                <span className="font-medium text-slate-700">Descripción</span>
                <VoiceDictationButton
                  disabled={pending}
                  onTranscript={(text) => {
                    setDescription((prev) => {
                      const base = prev.trim()
                      return base ? `${base} ${text}` : text
                    })
                  }}
                />
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Escribí o dictá: Res 28 oclusal 13 distal… Extracción 47"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <p className="mt-1 text-xs text-slate-500">
                Podés escribir a mano o tocar el ícono de micrófono para dictar.
              </p>
            </div>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">URL imagen (opcional)</span>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://…"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={submit}
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {pending ? 'Guardando…' : 'Grabar'}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                Detalle · {toInputDate(detail.notedAt)}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-900">{detail.description}</p>
              {detail.imageUrl && (
                <a
                  href={detail.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-sm text-teal-700 hover:underline"
                >
                  Ver imagen
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="text-sm text-slate-600 hover:text-slate-900"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {notes.length === 0 ? (
        <EmptyState
          title="Sin historia clínica"
          description="Todavía no hay entradas. Cargá la primera con Añadir (fecha + descripción)."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3">Opciones</th>
              </tr>
            </thead>
            <tbody>
              {notes.map((note) => (
                <tr key={note.id} className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                    {toInputDate(note.notedAt).split('-').reverse().join('-')}
                  </td>
                  <td className="px-4 py-3 text-slate-800">
                    <p className="line-clamp-3 whitespace-pre-wrap">{note.description}</p>
                    {note.createdByName && (
                      <p className="mt-1 text-xs text-slate-400">{note.createdByName}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetail(note)}
                        className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Detalles
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        className="rounded-md bg-teal-600 px-2 py-1 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(note.id)}
                        className="rounded-md bg-red-700 px-2 py-1 text-xs font-semibold text-white hover:bg-red-800"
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
        </div>
      )}

      <ConfirmDialog
        open={deleteId != null}
        title="Eliminar entrada"
        description="Se va a dar de baja esta entrada de la historia clínica (no borra el resto de la ficha)."
        confirmLabel="Eliminar"
        danger
        busy={pending}
        onCancel={() => setDeleteId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
