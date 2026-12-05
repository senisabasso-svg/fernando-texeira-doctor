import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { CLINIC_INFO } from '../data/clinicContext'
import { SUGGESTED_PROMPTS } from '../data/recommendations'
import { hasApiUrl } from '../lib/api'
import { checkChatReady, sendChatMessage, type ChatMessage } from '../lib/gemini'

function uid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

const WEB_SESSION_RE =
  /^web:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function getSessionId() {
  const key = 'ft_chat_session'
  const existing = sessionStorage.getItem(key)
  // Solo aceptamos sesión fuerte `web:` + UUID v4 (el backend ignora ids débiles y minta otra).
  if (existing && WEB_SESSION_RE.test(existing)) return existing
  const next = `web:${crypto.randomUUID()}`
  sessionStorage.setItem(key, next)
  return next
}

function persistSessionId(sessionId: string) {
  if (!WEB_SESSION_RE.test(sessionId)) return
  try {
    sessionStorage.setItem('ft_chat_session', sessionId)
  } catch {
    /* ignore */
  }
}

const WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'model',
  text: `¡Hola! Soy el asistente del consultorio del ${CLINIC_INFO.doctor}. Puedo orientarte sobre cuidados, horarios y servicios. La evaluación no tiene costo; los turnos se piden acá en Consultas (este chat) o al Tel. ${CLINIC_INFO.phoneDisplay}. ¿En qué te ayudo?`,
}

const CHAT_HISTORY_KEY = 'ft_chat_messages'

function loadStoredMessages(): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(CHAT_HISTORY_KEY)
    if (!raw) return [WELCOME]
    const parsed = JSON.parse(raw) as ChatMessage[]
    if (!Array.isArray(parsed) || parsed.length === 0) return [WELCOME]
    return parsed
  } catch {
    return [WELCOME]
  }
}

function renderBotText(text: string) {
  // Markdown liviano: **negrita** y saltos de línea (BUG-18)
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setMessages(loadStoredMessages())
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages))
    } catch {
      /* ignore quota */
    }
  }, [messages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, loading])

  useEffect(() => {
    let cancelled = false
    checkChatReady()
      .then((ok) => {
        if (!cancelled) setReady(ok)
      })
      .catch(() => {
        if (!cancelled) setReady(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSend(text: string) {
    const trimmed = text.trim()
    if (!trimmed || loading) return

    setError(null)
    setInput('')
    const userMsg: ChatMessage = { id: uid(), role: 'user', text: trimmed }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    setLoading(true)

    try {
      const { reply, sessionId } = await sendChatMessage(
        nextHistory.filter((m) => m.id !== 'welcome'),
        trimmed,
        getSessionId(),
      )
      if (sessionId) persistSessionId(sessionId)
      setMessages((prev) => [...prev, { id: uid(), role: 'model', text: reply }])
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('agente está en desarrollo')
          ? err.message
          : 'El agente está en desarrollo — volvé a intentar en unos momentos.'
      setError(msg)
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void handleSend(input)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend(input)
    }
  }

  const canChat = ready && hasApiUrl()

  return (
    <section className="chat-panel" aria-label="Chat con el asistente">
      {!hasApiUrl() && (
        <div className="banner banner-warn" role="status">
          Configurá <code>VITE_API_URL</code> apuntando al backend para activar el chat.
        </div>
      )}
      {hasApiUrl() && !ready && (
        <div className="banner banner-warn" role="status">
          El backend no tiene <code>GEMINI_API_KEY</code> configurada o no está disponible.
        </div>
      )}

      <div className="messages" role="log" aria-live="polite">
        {messages.map((m) => (
          <article
            key={m.id}
            className={`bubble ${m.role === 'user' ? 'bubble-user' : 'bubble-bot'}`}
          >
            {m.role === 'model' && (
              <img src="/logo.png" alt="" className="bubble-avatar" width={28} height={28} />
            )}
            <div className="bubble-body">
              <p className="whitespace-pre-wrap">
                {m.role === 'model' ? renderBotText(m.text) : m.text}
              </p>
            </div>
          </article>
        ))}

        {loading && (
          <article className="bubble bubble-bot">
            <img src="/logo.png" alt="" className="bubble-avatar" width={28} height={28} />
            <div className="bubble-body typing" aria-label="Escribiendo">
              <span />
              <span />
              <span />
            </div>
          </article>
        )}

        {error && (
          <div className="banner banner-error" role="alert">
            {error}
          </div>
        )}

        {messages.length <= 1 && !loading && (
          <div className="suggestions">
            <p className="suggestions-label">Preguntas frecuentes</p>
            <div className="suggestion-chips">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="chip"
                  onClick={() => void handleSend(prompt)}
                  disabled={!canChat || loading}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form className="composer" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="chat-input">
          Escribí tu consulta
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Escribí tu consulta…"
          disabled={loading || !canChat}
        />
        <button
          type="submit"
          className="send-btn"
          disabled={loading || !canChat || !input.trim()}
          aria-label="Enviar"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              fill="currentColor"
              d="M3.4 20.6 21 12 3.4 3.4l-.1 6.8L14 12 3.3 13.8z"
            />
          </svg>
        </button>
      </form>

      <p className="chat-footnote">
        Orientación general · Pedí tu turno por este chat · Tel.{' '}
        {CLINIC_INFO.phoneDisplay}
      </p>
    </section>
  )
}
