'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { MessageCircle, X } from 'lucide-react'

type Msg = { role: 'user' | 'model'; text: string }

export function AdminAssistantFab() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      inputRef.current?.focus()
    }
  }, [open, messages, pending])

  function send() {
    const text = input.trim()
    if (!text || pending) return
    setInput('')
    setError(null)
    const history = messages
    setMessages((m) => [...m, { role: 'user', text }])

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
    <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <div className="pointer-events-auto flex h-[min(70dvh,520px)] w-[min(100vw-2rem,380px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20">
          <div className="flex items-center justify-between bg-slate-950 px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Asistente del consultorio</p>
              <p className="text-[11px] text-slate-300">Turnos, pacientes e historial</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar chat"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3">
            {messages.length === 0 && (
              <div className="space-y-2 text-xs text-slate-500">
                <p>Ejemplos:</p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>“Diego Senisa, ¿qué fecha tiene turno?”</li>
                  <li>“¿Cuántos turnos tuvo Senisa este año?”</li>
                  <li>“Agenda de hoy”</li>
                </ul>
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={`${m.role}-${i}`}
                className={
                  m.role === 'user'
                    ? 'ml-6 rounded-xl bg-slate-900 px-3 py-2 text-sm text-white'
                    : 'mr-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 whitespace-pre-wrap'
                }
              >
                {m.text}
              </div>
            ))}
            {pending && <p className="text-xs text-slate-400">Consultando…</p>}
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div ref={bottomRef} />
          </div>

          <div className="flex gap-2 border-t border-slate-200 bg-white p-3">
            <input
              ref={inputRef}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
              value={input}
              placeholder="Preguntá por un paciente…"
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
              className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              Enviar
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-white shadow-lg shadow-teal-900/30 transition hover:bg-teal-600"
        aria-label={open ? 'Cerrar asistente' : 'Abrir asistente'}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  )
}
