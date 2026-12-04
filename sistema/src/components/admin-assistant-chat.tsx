'use client'

import { useState, useTransition } from 'react'

type Msg = { role: 'user' | 'model'; text: string }

function renderMarkdownLite(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

export function AdminAssistantChat() {
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function send() {
    const text = input.trim()
    if (!text || pending) return
    setInput('')
    setError(null)
    const history = messages
    const nextUser: Msg = { role: 'user', text }
    setMessages((m) => [...m, nextUser])

    startTransition(async () => {
      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, history }),
        })
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string }
        if (!res.ok || !data.reply) {
          setError(data.error || 'No se pudo obtener respuesta')
          return
        }
        setMessages((m) => [...m, { role: 'model', text: data.reply! }])
      } catch {
        setError('Error de red')
      }
    })
  }

  return (
    <div className="flex h-[min(70vh,640px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">
            Preguntá cosas como: “Diego Senisa qué fecha tiene turno”, “cuántos turnos tuvo Senisa
            este año”, “agenda de hoy”.
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={`${m.role}-${i}`}
            className={
              m.role === 'user'
                ? 'ml-8 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white'
                : 'mr-8 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800 whitespace-pre-wrap'
            }
          >
            {m.role === 'model' ? renderMarkdownLite(m.text) : m.text}
          </div>
        ))}
        {pending && <p className="text-xs text-slate-400">Consultando…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-3">
        <input
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
          value={input}
          placeholder="Escribí tu consulta…"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          disabled={pending}
        />
        <button
          type="button"
          onClick={send}
          disabled={pending || !input.trim()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Enviar
        </button>
      </div>
    </div>
  )
}
