import { useEffect, useState } from 'react'
import {
  adminCreateKnowledge,
  adminDeleteKnowledge,
  adminFetchKnowledge,
  adminPreviewKnowledge,
  adminUpdateKnowledge,
  type KnowledgeChannel,
  type KnowledgeChunkItem,
  type KnowledgeMatch,
} from '../lib/api'

type Props = {
  token: string
  onError: (msg: string | null) => void
}

type Draft = {
  topic: string
  keywordsText: string
  context: string
  active: boolean
  channel: KnowledgeChannel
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

function toDraft(c: KnowledgeChunkItem): Draft {
  return {
    topic: c.topic,
    keywordsText: c.keywords.join(', '),
    context: c.context,
    active: c.active,
    channel: c.channel,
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

export function AdminKnowledgeTab({ token, onError }: Props) {
  const [chunks, setChunks] = useState<KnowledgeChunkItem[]>([])
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft())
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [previewQ, setPreviewQ] = useState('')
  const [previewChannel, setPreviewChannel] = useState<'web' | 'whatsapp'>('web')
  const [matches, setMatches] = useState<KnowledgeMatch[]>([])

  async function reload() {
    const data = await adminFetchKnowledge(token)
    setChunks(data.chunks)
  }

  useEffect(() => {
    let cancelled = false
    adminFetchKnowledge(token)
      .then((data) => {
        if (!cancelled) setChunks(data.chunks)
      })
      .catch((err) => onError(err instanceof Error ? err.message : 'Error al cargar contexto'))
    return () => {
      cancelled = true
    }
  }, [token, onError])

  function openChunk(c: KnowledgeChunkItem) {
    setSelectedId(c.id)
    setDraft(toDraft(c))
    setSaved(false)
    onError(null)
  }

  function openNew() {
    setSelectedId('new')
    setDraft(emptyDraft())
    setSaved(false)
    onError(null)
  }

  async function save() {
    const keywords = parseKeywords(draft.keywordsText)
    if (!draft.topic.trim() || keywords.length === 0 || draft.context.trim().length < 10) {
      onError('Completá tema, al menos una palabra clave y el texto de contexto.')
      return
    }

    setBusy(true)
    onError(null)
    try {
      const body = {
        topic: draft.topic.trim(),
        keywords,
        context: draft.context.trim(),
        active: draft.active,
        channel: draft.channel,
        sortOrder: draft.sortOrder,
      }
      if (selectedId === 'new') {
        const { chunk } = await adminCreateKnowledge(token, body)
        await reload()
        openChunk(chunk)
      } else if (selectedId) {
        const { chunk } = await adminUpdateKnowledge(token, selectedId, body)
        await reload()
        openChunk(chunk)
      }
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!selectedId || selectedId === 'new') return
    if (!window.confirm('¿Eliminar esta ficha de contexto?')) return
    setBusy(true)
    try {
      await adminDeleteKnowledge(token, selectedId)
      setSelectedId(null)
      setDraft(emptyDraft())
      await reload()
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo eliminar')
    } finally {
      setBusy(false)
    }
  }

  async function runPreview() {
    if (!previewQ.trim()) return
    setBusy(true)
    onError(null)
    try {
      const data = await adminPreviewKnowledge(token, previewQ.trim(), previewChannel)
      setMatches(data.matches)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al probar')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="admin-section">
      <div className="admin-section-head">
        <h2>Contexto del agente</h2>
        <p>
          Fichas internas que el asistente usa según palabras clave. No son respuestas fijas: Gemini
          las lee y arma el mensaje. Las reglas de seguridad (no diagnosticar, etc.) no se editan
          acá.
        </p>
      </div>

      <div className="admin-knowledge-layout">
        <aside className="admin-knowledge-list">
          <button type="button" className="admin-primary-btn" onClick={openNew}>
            + Nueva ficha
          </button>
          <ul>
            {chunks.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={selectedId === c.id ? 'is-active' : ''}
                  onClick={() => openChunk(c)}
                >
                  <strong>{c.topic}</strong>
                  <span>
                    {c.active ? 'Activa' : 'Off'} · {c.channel} · {c.keywords.length} keys
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="admin-knowledge-editor">
          {selectedId == null ? (
            <div className="admin-empty">Elegí una ficha o creá una nueva.</div>
          ) : (
            <>
              <label className="admin-field">
                <span>Tema</span>
                <input
                  value={draft.topic}
                  onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                  placeholder="Ej: Horarios y disponibilidad"
                />
              </label>

              <label className="admin-field">
                <span>Palabras clave (separadas por coma)</span>
                <input
                  value={draft.keywordsText}
                  onChange={(e) => setDraft((d) => ({ ...d, keywordsText: e.target.value }))}
                  placeholder="horario, sábado, urgencia…"
                />
              </label>

              <label className="admin-field">
                <span>Notas de contexto (lo que lee el agente)</span>
                <textarea
                  className="admin-textarea"
                  rows={12}
                  value={draft.context}
                  onChange={(e) => setDraft((d) => ({ ...d, context: e.target.value }))}
                  placeholder="Hechos del consultorio, cuidados, qué decir y qué no…"
                />
              </label>

              <div className="admin-knowledge-row">
                <label className="admin-field">
                  <span>Canal</span>
                  <select
                    value={draft.channel}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        channel: e.target.value as KnowledgeChannel,
                      }))
                    }
                  >
                    <option value="ambos">Web y WhatsApp</option>
                    <option value="web">Solo web</option>
                    <option value="whatsapp">Solo WhatsApp</option>
                  </select>
                </label>

                <label className="admin-field">
                  <span>Orden</span>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={draft.sortOrder}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, sortOrder: Number(e.target.value) || 0 }))
                    }
                  />
                </label>

                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(e) => setDraft((d) => ({ ...d, active: e.target.checked }))}
                  />
                  <span>Ficha activa</span>
                </label>
              </div>

              <div className="admin-asset-actions">
                <button
                  type="button"
                  className="admin-primary-btn"
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {busy ? 'Guardando…' : 'Guardar'}
                </button>
                {selectedId !== 'new' && (
                  <button
                    type="button"
                    className="admin-ghost-btn"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    Eliminar
                  </button>
                )}
                {saved && <span className="admin-saved">Guardado</span>}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="admin-knowledge-preview">
        <h3>Probar pregunta</h3>
        <p>Simula qué fichas se inyectarían (no envía mensaje al paciente).</p>
        <div className="admin-knowledge-row">
          <label className="admin-field" style={{ flex: 1 }}>
            <span>Pregunta de prueba</span>
            <input
              value={previewQ}
              onChange={(e) => setPreviewQ(e.target.value)}
              placeholder="¿Atienden el sábado?"
            />
          </label>
          <label className="admin-field">
            <span>Canal</span>
            <select
              value={previewChannel}
              onChange={(e) => setPreviewChannel(e.target.value as 'web' | 'whatsapp')}
            >
              <option value="web">Web</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </label>
          <button
            type="button"
            className="admin-primary-btn"
            disabled={busy || !previewQ.trim()}
            onClick={() => void runPreview()}
          >
            Probar
          </button>
        </div>
        {matches.length > 0 ? (
          <ul className="admin-match-list">
            {matches.map((m) => (
              <li key={m.id}>
                <strong>
                  {m.topic} · score {m.score}
                </strong>
                <span>
                  {m.channel} · {m.slug}
                </span>
                <p>{m.contextPreview}</p>
              </li>
            ))}
          </ul>
        ) : (
          previewQ && !busy && <p className="admin-muted">Sin matches (usaría fallback de fichas base).</p>
        )}
      </div>
    </section>
  )
}
