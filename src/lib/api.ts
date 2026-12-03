const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export type SiteAsset = {
  id: string
  key: string
  label: string
  url: string
  sortOrder: number
  updatedAt?: string
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error ${res.status}`)
  }
  return data
}

/** Assets públicos de la landing (sin auth). */
export async function fetchAssets(): Promise<SiteAsset[]> {
  if (!API_BASE) return []
  const res = await fetch(`${API_BASE}/api/assets`)
  const data = await parseJson<{ assets: SiteAsset[] }>(res)
  return data.assets
}

export async function logChatQuestion(input: {
  question: string
  answer?: string
  sessionId?: string
}): Promise<void> {
  if (!API_BASE) return
  try {
    await fetch(`${API_BASE}/api/chat-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
  } catch {
    // No bloquear el chat si el backend no está disponible
  }
}

export function hasApiUrl() {
  return Boolean(API_BASE)
}

export { API_BASE }
