'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  createDevelopmentRequest,
  createDevelopmentRequestReply,
} from '@/app/actions/development-requests'

export type DevelopmentRequestReplyItem = {
  id: string
  message: string
  authorName: string
  createdAt: string
}

export type DevelopmentRequestItem = {
  id: string
  message: string
  authorName: string
  createdAt: string
  replies: DevelopmentRequestReplyItem[]
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('es-UY', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function RequestCard({ item }: { item: DevelopmentRequestItem }) {
  const router = useRouter()
  const [reply, setReply] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onReply(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await createDevelopmentRequestReply({ requestId: item.id, message: reply })
      setReply('')
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo responder.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-3 text-sm">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-500">
        <span className="font-medium text-slate-700">{item.authorName}</span>
        <time dateTime={item.createdAt}>{formatWhen(item.createdAt)}</time>
      </div>
      <p className="whitespace-pre-wrap text-slate-800">{item.message}</p>

      {item.replies.length > 0 && (
        <ul className="mt-3 space-y-2 border-l-2 border-teal-200 pl-3">
          {item.replies.map((r) => (
            <li key={r.id} className="rounded-lg bg-white/80 px-2.5 py-2">
              <div className="mb-0.5 flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-medium text-teal-800">{r.authorName}</span>
                <time dateTime={r.createdAt}>{formatWhen(r.createdAt)}</time>
              </div>
              <p className="whitespace-pre-wrap text-slate-700">{r.message}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-xs font-semibold text-teal-700 hover:text-teal-900"
          >
            {item.replies.length > 0 ? 'Responder' : 'Comentar'}
          </button>
        ) : (
          <form onSubmit={onReply} className="space-y-2">
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              required
              rows={3}
              maxLength={4000}
              autoFocus
              placeholder="Escribí tu respuesta…"
              className="w-full resize-y rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 outline-none ring-teal-600/30 focus:ring-2"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busy || reply.trim().length < 1}
                className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Enviando…' : 'Enviar respuesta'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  setReply('')
                  setError(null)
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              {error && <span className="text-xs text-red-700">{error}</span>}
            </div>
          </form>
        )}
      </div>
    </li>
  )
}

export function DevelopmentRequestsPanel({ items }: { items: DevelopmentRequestItem[] }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setOk(false)
    try {
      await createDevelopmentRequest({ message })
      setMessage('')
      setOk(true)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        onSubmit={onSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="text-sm font-semibold text-slate-900">Nueva solicitud</h2>
        <p className="mt-1 text-sm text-slate-600">
          Contá la mejora o idea. Queda registrada con tu nombre y la fecha.
        </p>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          rows={8}
          maxLength={4000}
          placeholder="Ej: En agenda del día sería útil filtrar por categoría…"
          className="mt-4 w-full resize-y rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none ring-teal-600/30 focus:ring-2"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy || message.trim().length < 3}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Enviando…' : 'Enviar solicitud'}
          </button>
          {ok && <span className="text-sm text-emerald-700">Enviada.</span>}
          {error && <span className="text-sm text-red-700">{error}</span>}
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Ver solicitudes</h2>
        <p className="mt-1 text-sm text-slate-600">
          {items.length === 0
            ? 'Todavía no hay solicitudes.'
            : `${items.length} solicitud${items.length === 1 ? '' : 'es'} (más recientes primero). Podés responder cada una.`}
        </p>
        <ul className="mt-4 max-h-[32rem] space-y-3 overflow-y-auto">
          {items.map((item) => (
            <RequestCard key={item.id} item={item} />
          ))}
        </ul>
      </div>
    </div>
  )
}
