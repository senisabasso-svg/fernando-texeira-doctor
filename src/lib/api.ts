const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export type SiteAsset = {
  id: string
  key: string
  label: string
  url: string
  sortOrder: number
  updatedAt?: string
}

export type ChatLogItem = {
  id: string
  question: string
  answer: string | null
  sessionId: string | null
  createdAt: string
}

function authHeaders(token?: string | null): HeadersInit {
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error ${res.status}`)
  }
  return data
}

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

export async function adminLogin(email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  return parseJson<{ token: string; email: string }>(res)
}

export async function adminMe(token: string) {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: authHeaders(token),
  })
  return parseJson<{ email: string }>(res)
}

export async function adminUpdateAssetUrl(token: string, key: string, url: string) {
  const res = await fetch(`${API_BASE}/api/assets/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ url }),
  })
  return parseJson<{ asset: SiteAsset }>(res)
}

export async function adminUploadAsset(token: string, key: string, file: File) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${API_BASE}/api/assets/${encodeURIComponent(key)}/upload`, {
    method: 'POST',
    headers: authHeaders(token),
    body: form,
  })
  return parseJson<{ asset: SiteAsset }>(res)
}

export type ChatLogFilters = {
  page?: number
  pageSize?: number
  from?: string
  to?: string
  q?: string
  topic?: string
}

export async function adminFetchChatLogs(token: string, filters: ChatLogFilters = {}) {
  const params = new URLSearchParams()
  params.set('page', String(filters.page ?? 1))
  params.set('pageSize', String(filters.pageSize ?? 40))
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  if (filters.topic && filters.topic !== 'todos') params.set('topic', filters.topic)

  const res = await fetch(`${API_BASE}/api/chat-logs?${params}`, {
    headers: authHeaders(token),
  })
  return parseJson<{
    total: number
    page: number
    pageSize: number
    items: ChatLogItem[]
    topicStats?: Record<string, number>
  }>(res)
}

export type KnowledgeChannel = 'ambos' | 'web' | 'whatsapp'

export type KnowledgeChunkItem = {
  id: string
  slug: string
  topic: string
  keywords: string[]
  context: string
  active: boolean
  channel: KnowledgeChannel
  sortOrder: number
  updatedAt?: string
}

export type KnowledgeMatch = {
  id: string
  slug: string
  topic: string
  score: number
  channel: KnowledgeChannel
  contextPreview: string
}

export async function adminFetchKnowledge(token: string) {
  const res = await fetch(`${API_BASE}/api/knowledge`, {
    headers: authHeaders(token),
  })
  return parseJson<{ chunks: KnowledgeChunkItem[] }>(res)
}

export async function adminCreateKnowledge(
  token: string,
  body: {
    topic: string
    keywords: string[]
    context: string
    active?: boolean
    channel?: KnowledgeChannel
    sortOrder?: number
  },
) {
  const res = await fetch(`${API_BASE}/api/knowledge`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(body),
  })
  return parseJson<{ chunk: KnowledgeChunkItem }>(res)
}

export async function adminUpdateKnowledge(
  token: string,
  id: string,
  body: {
    topic: string
    keywords: string[]
    context: string
    active?: boolean
    channel?: KnowledgeChannel
    sortOrder?: number
  },
) {
  const res = await fetch(`${API_BASE}/api/knowledge/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(body),
  })
  return parseJson<{ chunk: KnowledgeChunkItem }>(res)
}

export async function adminDeleteKnowledge(token: string, id: string) {
  const res = await fetch(`${API_BASE}/api/knowledge/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  })
  return parseJson<{ ok: boolean }>(res)
}

export async function adminPreviewKnowledge(
  token: string,
  question: string,
  channel: 'web' | 'whatsapp' = 'web',
) {
  const res = await fetch(`${API_BASE}/api/knowledge/preview`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify({ question, channel }),
  })
  return parseJson<{ matches: KnowledgeMatch[] }>(res)
}

export function hasApiUrl() {
  return Boolean(API_BASE)
}

export { API_BASE }
