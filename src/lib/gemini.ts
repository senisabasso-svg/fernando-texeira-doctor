import { API_BASE, hasApiUrl } from './api'

export type ChatMessage = {
  id: string
  role: 'user' | 'model'
  text: string
}

const DEV_ERROR =
  'El agente está en desarrollo — volvé a intentar en unos momentos.'

/**
 * El chat web habla con el backend. La API key de Gemini vive solo en el server.
 */
export async function sendChatMessage(
  history: ChatMessage[],
  userText: string,
  sessionId?: string,
): Promise<{ reply: string; sessionId?: string }> {
  if (!hasApiUrl()) {
    throw new Error(DEV_ERROR)
  }

  const res = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: userText,
      sessionId,
      history: history
        .filter((m) => m.text.trim())
        .map((m) => ({ role: m.role, text: m.text })),
    }),
  })

  const data = (await res.json().catch(() => ({}))) as {
    reply?: string
    error?: string
    sessionId?: string
  }
  if (!res.ok || !data.reply) {
    throw new Error(data.error || DEV_ERROR)
  }
  return { reply: data.reply, sessionId: data.sessionId }
}

export async function checkChatReady(): Promise<boolean> {
  if (!hasApiUrl()) return false
  try {
    const res = await fetch(`${API_BASE}/api/chat/status`)
    if (!res.ok) return false
    const data = (await res.json()) as { ready?: boolean }
    return Boolean(data.ready)
  } catch {
    return false
  }
}
