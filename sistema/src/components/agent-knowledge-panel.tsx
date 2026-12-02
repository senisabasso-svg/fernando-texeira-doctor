'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  createKnowledgeChunkAction,
  deleteKnowledgeChunkAction,
  previewKnowledgeAction,
  updateKnowledgeChunkAction,
} from '@/app/actions/agent-knowledge'

export type KnowledgeChunkRow = {
  id: string
  slug: string
  topic: string
  keywords: string[]
  context: string
  active: boolean
  channel: string
  sortOrder: number
}

type Channel = 'ambos' | 'web' | 'whatsapp'

type Draft = {
  topic: string
  keywordsText: string
  context: string
  active: boolean
  channel: Channel
  sortOrder: number
}

const emptyDraft = (): Draft => ({
  topic: '',
  keywordsText: '',
  context: '',
  active: true,
  channel: 'ambos',
  sortOrder: 100,
})

function toDraft(c: KnowledgeChunkRow): Draft {
  return {
    topic: c.topic,
    keywordsText: c.keywords.join(', '),
    context: c.context,
    active: c.active,
    channel: (c.channel as Channel) || 'ambos',
    sortOrder: c.sortOrder,
  }
}

function parseKeywords(text: string) {
  return [
    ...new Set(
      text
        .split(/[,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean),
    ),
  ]
}

export function AgentKnowledgePanel({ initialChunks }: { initialChunks: KnowledgeChunkRow[] }) {
  const router = useRouter()
  const [chunks, setChunks] = useState(initialChunks)
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [previewQ, setPreviewQ] = useState('')
  const [previewChannel, setPreviewChannel] = useState<'web' | 'whatsapp'>('whatsapp')
  const [matches, setMatches] = useState<
    { id: string; topic: string; score: number; channel: string; slug: string; contextPreview: string }[]
  >([])

  const selectedLabel = useMemo(() => {
    if (selectedId === 'new') return 'Nueva ficha'
    return chunks.find((c) => c.id === selectedId)?.topic ?? null
  }, [chunks, selectedId])

  function openChunk(c: KnowledgeChunkRow) {
    setSelectedId(c.id)
    setDraft(toDraft(c))
    setSaved(false)
    setError(null)
  }

  function openNew() {
    setSelectedId('new')
    setDraft(emptyDraft())
    setSaved(false)
    setError(null)
  }

  async function save() {
    const keywords = parseKeywords(draft.keywordsText)
    if (!draft.topic.trim() || keywords.length === 0 || draft.context.trim().length < 10) {
      setError('Completá tema, al menos una palabra clave y el texto de contexto.')
      return
    }
    setBusy(true)
    setError(null)
    const body = {
      topic: draft.topic.trim(),
      keywords,
      context: draft.context.trim(),
      active: draft.active,
      channel: draft.channel,
      sortOrder: draft.sortOrder,
    }
    try {
      if (selectedId === 'new') {
        const res = await createKnowledgeChunkAction(body)
        if (!res.ok) {
          setError(res.error)
          return
        }
        setChunks((prev) => [...prev, res.chunk].sort((a, b) => a.sortOrder - b.sortOrder || a.topic.localeCompare(b.topic)))
        openChunk(res.chunk)
      } else if (selectedId) {
        const res = await updateKnowledgeChunkAction(selectedId, body)
        if (!res.ok) {
          setError(res.error)
          return
        }
        setChunks((prev) => prev.map((c) => (c.id === res.chunk.id ? res.chunk : c)))
        openChunk(res.chunk)
      }
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!selectedId || selectedId === 'new') return
    if (!window.confirm('¿Eliminar esta ficha de contexto?')) return
    setBusy(true)
    setError(null)
    try {
      const res = await deleteKnowledgeChunkAction(selectedId)
      if (!res.ok) {
        setError(res.error)
        return
      }
      setChunks((prev) => prev.filter((c) => c.id !== selectedId))
      setSelectedId(null)
      setDraft(emptyDraft())
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  async function runPreview() {
    if (!previewQ.trim()) return
    setBusy(true)
    setError(null)
    try {
      const res = await previewKnowledgeAction(previewQ.trim(), previewChannel)
      if (!res.ok) {
        setError(res.error)
        return
      }
      setMatches(res.matches)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-3">
          <button
            type="button"
            onClick={openNew}
            className="mb-3 w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            + Nueva ficha
          </button>
          <ul className="space-y-1">
            {chunks.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => openChunk(c)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                    selectedId === c.id ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'
                  }`}
                >
                  <strong className="block font-semibold">{c.topic}</strong>
                  <span className={`text-xs ${selectedId === c.id ? 'text-slate-300' : 'text-slate-500'}`}>
                    {c.active ? 'Activa' : 'Off'} · {c.channel} · {c.keywords.length} keys
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          {selectedId == null ? (
            <p className="text-sm text-slate-500">Elegí una ficha o creá una nueva.</p>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Editando: {selectedLabel}
              </p>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Tema</span>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  value={draft.topic}
                  onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                  placeholder="Ej: Horarios y disponibilidad"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Palabras clave (coma)</span>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  value={draft.keywordsText}
                  onChange={(e) => setDraft((d) => ({ ...d, keywordsText: e.target.value }))}
                  placeholder="horario, sábado, urgencia…"
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Notas de contexto</span>
                <textarea
                  className="min-h-48 w-full rounded-lg border border-slate-300 px-3 py-2"
                  rows={12}
                  value={draft.context}
                  onChange={(e) => setDraft((d) => ({ ...d, context: e.target.value }))}
                  placeholder="Hechos del consultorio, cuidados, qué decir y qué no…"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Canal</span>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={draft.channel}
                    onChange={(e) => setDraft((d) => ({ ...d, channel: e.target.value as Channel }))}
                  >
                    <option value="ambos">Web y WhatsApp</option>
                    <option value="web">Solo web</option>
                    <option value="whatsapp">Solo WhatsApp</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Orden</span>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={draft.sortOrder}
                    onChange={(e) => setDraft((d) => ({ ...d, sortOrder: Number(e.target.value) || 0 }))}
                  />
                </label>
                <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))}
                  />
                  Ficha activa
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save()}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
                {selectedId !== 'new' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove()}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Eliminar
                  </button>
                )}
                {saved && <span className="text-sm text-emerald-700">Guardado</span>}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">Probar pregunta</h3>
        <p className="mt-1 text-sm text-slate-600">
          Simula qué fichas se inyectarían (no envía mensaje al paciente).
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1 text-sm">
            <span className="mb-1 block font-medium text-slate-700">Pregunta</span>
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={previewQ}
              onChange={(e) => setPreviewQ(e.target.value)}
              placeholder="¿Atienden el sábado?"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Canal</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={previewChannel}
              onChange={(e) => setPreviewChannel(e.target.value as 'web' | 'whatsapp')}
            >
              <option value="web">Web</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <button
            type="button"
            disabled={busy || !previewQ.trim()}
            onClick={() => void runPreview()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            Probar
          </button>
        </div>
        {matches.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {matches.map((m) => (
              <li key={m.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                <strong>
                  {m.topic} · score {m.score}
                </strong>
                <div className="text-xs text-slate-500">
                  {m.channel} · {m.slug}
                </div>
                <p className="mt-1 text-slate-700">{m.contextPreview}</p>
              </li>
            ))}
          </ul>
        ) : (
          previewQ && !busy && (
            <p className="mt-3 text-sm text-slate-500">Sin matches (usaría fallback de fichas base).</p>
          )
        )}
      </div>
    </div>
  )
}
