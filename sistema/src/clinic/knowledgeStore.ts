import { prisma } from '@/lib/prisma'

export type KnowledgeChannel = 'ambos' | 'web' | 'whatsapp'

export type RuntimeChunk = {
  id: string
  slug: string
  topic: string
  keywords: string[]
  context: string
  active: boolean
  channel: KnowledgeChannel
  sortOrder: number
}

let cache: RuntimeChunk[] | null = null
let cacheAt = 0
const CACHE_MS = 15_000

export function invalidateKnowledgeCache() {
  cache = null
  cacheAt = 0
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

function channelMatches(chunkChannel: string, request: 'web' | 'whatsapp') {
  if (chunkChannel === 'ambos') return true
  return chunkChannel === request
}

export async function loadKnowledgeChunks(force = false): Promise<RuntimeChunk[]> {
  const now = Date.now()
  if (!force && cache && now - cacheAt < CACHE_MS) return cache

  const rows = await prisma.knowledgeChunk.findMany({
    orderBy: [{ sortOrder: 'asc' }, { topic: 'asc' }],
  })

  cache = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    topic: r.topic,
    keywords: r.keywords,
    context: r.context,
    active: r.active,
    channel: (r.channel as KnowledgeChannel) || 'ambos',
    sortOrder: r.sortOrder,
  }))
  cacheAt = now
  return cache
}

export type MatchResult = {
  chunk: RuntimeChunk
  score: number
}

export async function matchKnowledgeChunks(input: {
  question: string
  channel?: 'web' | 'whatsapp'
  limit?: number
  includeInactive?: boolean
}): Promise<MatchResult[]> {
  const channel = input.channel ?? 'web'
  const limit = input.limit ?? 3
  const chunks = await loadKnowledgeChunks()
  const q = normalize(input.question)

  const scored = chunks
    .filter((c) => (input.includeInactive ? true : c.active))
    .filter((c) => channelMatches(c.channel, channel))
    .map((chunk) => {
      let score = 0
      for (const kw of chunk.keywords) {
        const k = normalize(kw)
        if (!k) continue
        if (q.includes(k)) score += k.length > 5 ? 3 : 2
      }
      const topicNorm = normalize(chunk.topic)
      if (topicNorm && q.includes(topicNorm)) score += 4
      return { chunk, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.sortOrder - b.chunk.sortOrder)
    .slice(0, limit)

  return scored
}

export async function retrieveKnowledgeContext(
  userText: string,
  channel: 'web' | 'whatsapp' = 'web',
  limit = 3,
): Promise<string> {
  const chunks = await loadKnowledgeChunks()
  const activeForChannel = chunks.filter((c) => c.active && channelMatches(c.channel, channel))

  const scored = await matchKnowledgeChunks({ question: userText, channel, limit })

  if (scored.length === 0) {
    const fallbackSlugs = ['horarios', 'turnos', 'precios-evaluacion']
    const fallback = fallbackSlugs
      .map((slug) => activeForChannel.find((c) => c.slug === slug))
      .filter(Boolean) as RuntimeChunk[]

    if (fallback.length) {
      return fallback.map((c) => `### ${c.topic}\n${c.context}`).join('\n\n')
    }

    return activeForChannel
      .slice(0, limit)
      .map((c) => `### ${c.topic}\n${c.context}`)
      .join('\n\n')
  }

  return scored.map((s) => `### ${s.chunk.topic}\n${s.chunk.context}`).join('\n\n')
}

export function slugifyTopic(topic: string) {
  const base = normalize(topic)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return base || `ficha-${Date.now()}`
}
