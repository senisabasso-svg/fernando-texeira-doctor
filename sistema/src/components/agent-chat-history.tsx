'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  listAgentChatLogsAction,
  type AgentChatContact,
} from '@/app/actions/agent-chat-logs'

const TOPICS = [
  { id: 'todos', label: 'Todos' },
  { id: 'turnos', label: 'Turnos' },
  { id: 'ortodoncia', label: 'Ortodoncia' },
  { id: 'implantes', label: 'Implantes' },
  { id: 'pagos', label: 'Pagos / precios' },
  { id: 'horarios', label: 'Horarios' },
  { id: 'urgencia', label: 'Dolor / urgencia' },
  { id: 'general', label: 'General' },
  { id: 'errores', label: 'Errores del bot' },
] as const

type LogItem = {
  id: string
  question: string
  answer: string | null
  sessionId: string | null
  createdAt: Date | string
}

function detectTopic(question: string, answer: string | null): string {
  const text = `${question} ${answer ?? ''}`.toLowerCase()
  if ((answer ?? '').startsWith('[error]')) return 'Error'
  // Urgencia primero (BUG-15)
  if (/dolor|hinchaz|sangr|urgencia|infección|fiebre|trismo|disfagia|molesta/.test(text)) {
    return 'Urgencia'
  }
  if (/turno|agenda|cita|reserv/.test(text)) return 'Turnos'
  if (/ortodoncia|bracket|alineador|frenos/.test(text)) return 'Ortodoncia'
  if (/implante/.test(text)) return 'Implantes'
  if (/pago|precio|costo|cosalco|mercado pago|tarjeta/.test(text)) return 'Pagos'
  if (/horario|abre|cierr/.test(text)) return 'Horarios'
  return 'General'
}

type Props = {
  initial: {
    total: number
    page: number
    pageSize: number
    items: LogItem[]
    topicStats: Record<string, number>
  }
  contacts: AgentChatContact[]
}

export function AgentChatHistory({ initial, contacts }: Props) {
  const [items, setItems] = useState(initial.items)
  const [total, setTotal] = useState(initial.total)
  const [topicStats, setTopicStats] = useState(initial.topicStats)
  const [page, setPage] = useState(initial.page)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [q, setQ] = useState('')
  const [appliedQ, setAppliedQ] = useState('')
  const [phone, setPhone] = useState('')
  const [appliedPhone, setAppliedPhone] = useState('')
  const [selectedContact, setSelectedContact] = useState('')
  const [topic, setTopic] = useState('todos')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const contactOptions = useMemo(() => contacts, [contacts])

  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / (initial.pageSize || 30))), [total, initial.pageSize])

  function reload(next: {
    page?: number
    topic?: string
    from?: string
    to?: string
    q?: string
    phone?: string
  }) {
    const p = next.page ?? page
    const t = next.topic ?? topic
    const f = next.from ?? from
    const tt = next.to ?? to
    const qq = next.q ?? appliedQ
    const ph = next.phone ?? appliedPhone
    startTransition(async () => {
      setError(null)
      try {
        const data = await listAgentChatLogsAction({
          page: p,
          pageSize: initial.pageSize || 30,
          topic: t,
          from: f || undefined,
          to: tt || undefined,
          q: qq || undefined,
          phone: ph || undefined,
        })
        setItems(data.items)
        setTotal(data.total)
        setTopicStats(data.topicStats)
        setPage(data.page)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cargar historial')
      }
    })
  }

  function applySearch() {
    setAppliedQ(q)
    setAppliedPhone(phone)
    reload({ page: 1, q, phone })
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-2xl font-semibold text-slate-900">{total}</div>
          <div className="text-xs text-slate-500">Resultados</div>
        </div>
        {(['turnos', 'pagos', 'urgencia', 'errores'] as const).map((key) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-2xl font-semibold text-slate-900">{topicStats[key] ?? 0}</div>
            <div className="text-xs text-slate-500">{TOPICS.find((t) => t.id === key)?.label ?? key}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:flex-wrap lg:items-end">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Desde</span>
          <input
            type="date"
            className="rounded-lg border border-slate-300 px-3 py-2"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              reload({ page: 1, from: e.target.value })
            }}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Hasta</span>
          <input
            type="date"
            className="rounded-lg border border-slate-300 px-3 py-2"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              reload({ page: 1, to: e.target.value })
            }}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Tema</span>
          <select
            className="rounded-lg border border-slate-300 px-3 py-2"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value)
              reload({ page: 1, topic: e.target.value })
            }}
          >
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-[220px] text-sm">
          <span className="mb-1 block font-medium text-slate-700">Contactos</span>
          <select
            className="w-full min-w-[220px] rounded-lg border border-slate-300 px-3 py-2"
            value={selectedContact}
            onChange={(e) => {
              const value = e.target.value
              setSelectedContact(value)
              const nextPhone = value
              setPhone(nextPhone)
              setAppliedPhone(nextPhone)
              reload({ page: 1, phone: nextPhone })
            }}
          >
            <option value="">Todos los que contactaron</option>
            {contactOptions.map((c) => (
              <option key={c.sessionId} value={c.sessionId}>
                {c.label} · {c.count} msg
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-[180px] text-sm">
          <span className="mb-1 block font-medium text-slate-700">Nº contacto</span>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
            value={phone}
            placeholder="096… o 598…"
            inputMode="tel"
            onChange={(e) => {
              setPhone(e.target.value)
              setSelectedContact('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applySearch()
            }}
          />
        </label>
        <label className="block min-w-[220px] flex-1 text-sm">
          <span className="mb-1 block font-medium text-slate-700">Buscar texto</span>
          <div className="flex gap-2">
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={q}
              placeholder="Ej: evaluación, brackets…"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applySearch()
              }}
            />
            <button
              type="button"
              disabled={pending}
              onClick={applySearch}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              Buscar
            </button>
          </div>
        </label>
        <button
          type="button"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          onClick={() => {
            setFrom('')
            setTo('')
            setQ('')
            setAppliedQ('')
            setPhone('')
            setAppliedPhone('')
            setSelectedContact('')
            setTopic('todos')
            reload({ page: 1, from: '', to: '', q: '', phone: '', topic: 'todos' })
          }}
        >
          Limpiar
        </button>
      </div>

      <div className={`space-y-3 ${pending ? 'opacity-60' : ''}`}>
        {items.map((log) => {
          const tag = detectTopic(log.question, log.answer)
          const isError = (log.answer ?? '').startsWith('[error]')
          return (
            <article
              key={log.id}
              className={`rounded-xl border bg-white p-4 ${isError ? 'border-red-200' : 'border-slate-200'}`}
            >
              <div className="mb-2 flex flex-wrap gap-2 text-xs text-slate-500">
                <time dateTime={String(log.createdAt)}>
                  {new Date(log.createdAt).toLocaleString('es-UY')}
                </time>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{tag}</span>
                {log.sessionId && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                    {log.sessionId.startsWith('wa:') ? 'WhatsApp' : 'Web'} · {log.sessionId}
                  </span>
                )}
              </div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pregunta</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">{log.question}</p>
              {log.answer && (
                <>
                  <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Respuesta
                  </h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{log.answer}</p>
                </>
              )}
            </article>
          )
        })}
        {items.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No hay mensajes con estos filtros.
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={page <= 1 || pending}
          onClick={() => reload({ page: page - 1 })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
        >
          Anterior
        </button>
        <span className="text-sm text-slate-600">
          Página {page} de {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount || pending}
          onClick={() => reload({ page: page + 1 })}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40"
        >
          Siguiente
        </button>
      </div>
    </div>
  )
}
