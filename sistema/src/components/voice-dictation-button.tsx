'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import clsx from 'clsx'

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

function createRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Ctor) return null
  return new Ctor()
}

type Props = {
  onTranscript: (text: string) => void
  disabled?: boolean
  className?: string
}

export function VoiceDictationButton({ onTranscript, disabled, className }: Props) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const onTranscriptRef = useRef(onTranscript)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
  }, [onTranscript])

  useEffect(() => {
    setSupported(Boolean(createRecognition()))
    return () => {
      try {
        recognitionRef.current?.abort()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
  }, [])

  function stop() {
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore
    }
    setListening(false)
  }

  function start() {
    setHint(null)
    const recognition = createRecognition()
    if (!recognition) {
      setHint('Este navegador no permite dictado por voz. Probá Chrome o la app instalada en Android.')
      return
    }

    // Rioplatense: es-AR suele reconocer mejor que es-UY en Chrome
    recognition.lang = 'es-AR'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.maxAlternatives = 1

    recognition.onresult = (event) => {
      let chunk = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) chunk += result[0].transcript
      }
      const cleaned = chunk.trim()
      if (cleaned) onTranscriptRef.current(cleaned)
    }

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setHint('Permití el micrófono para dictar la nota.')
      } else if (event.error === 'no-speech') {
        setHint('No se escuchó nada. Tocá de nuevo e intentá hablar.')
      } else if (event.error !== 'aborted') {
        setHint('No se pudo dictar. Podés seguir escribiendo a mano.')
      }
      setListening(false)
    }

    recognition.onend = () => {
      setListening(false)
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      setHint('No se pudo iniciar el micrófono.')
      setListening(false)
    }
  }

  if (!supported) {
    return (
      <p className="text-xs text-slate-500">
        Dictado por voz no disponible en este navegador. Escribí la nota o usá Chrome / Android.
      </p>
    )
  }

  return (
    <div className={clsx('flex flex-col items-end gap-1', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => (listening ? stop() : start())}
        aria-pressed={listening}
        aria-label={listening ? 'Detener dictado' : 'Dictar por voz'}
        title={listening ? 'Detener dictado' : 'Dictar por voz'}
        className={clsx(
          'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition',
          listening
            ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
          disabled && 'opacity-60',
        )}
      >
        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        {listening ? 'Escuchando…' : 'Voz'}
      </button>
      {listening && (
        <p className="text-[11px] font-medium text-teal-700">Hablá ahora · tocá de nuevo para parar</p>
      )}
      {hint && !listening && <p className="max-w-[16rem] text-right text-[11px] text-amber-700">{hint}</p>}
    </div>
  )
}
