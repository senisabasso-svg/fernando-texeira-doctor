'use server'

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { digitsOnly, phoneSearchVariants } from '@/lib/phone'

const TOPICS = {
  urgencia: ['dolor', 'hinchaz', 'sangr', 'urgencia', 'infección', 'fiebre', 'trismo', 'disfagia', 'molesta'],
  turnos: ['turno', 'agenda', 'cita', 'reserv'],
  ortodoncia: ['ortodoncia', 'bracket', 'brackets', 'alineador', 'frenos'],
  implantes: ['implante', 'implantes'],
  pagos: ['pago', 'pagos', 'precio', 'costo', 'cosalco', 'mercado pago', 'tarjeta'],
  horarios: ['horario', 'abre', 'cierr', 'lunes', 'martes', 'viernes'],
} as const

/** Clasificación exclusiva: urgencia gana sobre el resto. */
export function classifyChatTopic(question: string, answer: string | null): string {
  if ((answer ?? '').startsWith('[error]')) return 'errores'
  const text = `${question} ${answer ?? ''}`.toLowerCase()
  for (const [key, words] of Object.entries(TOPICS)) {
    if (words.some((w) => text.includes(w))) return key
  }
  return 'general'
}

function topicWhere(topic: string): Prisma.ChatLogWhereInput | null {
  if (!topic || topic === 'todos') return null
  if (topic === 'errores') return { answer: { startsWith: '[error]' } }
  if (topic === 'general') {
    // Sin palabras de temas conocidos y sin error
    return {
      AND: [
        { NOT: { answer: { startsWith: '[error]' } } },
        ...Object.values(TOPICS).flat().map((w) => ({
          AND: [
            { NOT: { question: { contains: w, mode: 'insensitive' as const } } },
            { NOT: { answer: { contains: w, mode: 'insensitive' as const } } },
          ],
        })),
      ],
    }
  }
  const words = TOPICS[topic as keyof typeof TOPICS]
  if (!words) return null
  return {
    OR: words.flatMap((w) => [
      { question: { contains: w, mode: 'insensitive' as const } },
      { answer: { contains: w, mode: 'insensitive' as const } },
    ]),
  }
}

export type ChatLogFilters = {
  page?: number
  pageSize?: number
  q?: string
  phone?: string
  topic?: string
  from?: string
  to?: string
}

function phoneSessionWhere(phoneRaw: string): Prisma.ChatLogWhereInput | null {
  const raw = phoneRaw.trim()
  if (!raw) return null

  const variants = new Set<string>()
  variants.add(raw)
  variants.add(raw.toLowerCase())

  const digits = digitsOnly(raw)
  if (digits) {
    variants.add(digits)
    variants.add(`wa:${digits}`)
    for (const v of phoneSearchVariants(raw)) {
      variants.add(v)
      variants.add(`wa:${v}`)
      const noPlus = v.replace(/^\+/, '')
      variants.add(noPlus)
      variants.add(`wa:${noPlus}`)
    }
  }

  // También si pegaron "wa:598..."
  if (raw.toLowerCase().startsWith('wa:')) {
    const rest = raw.slice(3)
    variants.add(rest)
    for (const v of phoneSearchVariants(rest)) {
      variants.add(v)
      variants.add(`wa:${v}`)
    }
  }

  return {
    OR: [...variants]
      .filter(Boolean)
      .map((v) => ({ sessionId: { contains: v, mode: 'insensitive' as const } })),
  }
}

export async function listAgentChatLogsAction(filters: ChatLogFilters = {}) {
  await requireRole('ADMIN')

  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 30))
  const skip = (page - 1) * pageSize
  const q = (filters.q ?? '').trim()
  const phone = (filters.phone ?? '').trim()
  const topic = (filters.topic ?? 'todos').trim()
  const from = (filters.from ?? '').trim()
  const to = (filters.to ?? '').trim()

  const where: Prisma.ChatLogWhereInput = { AND: [] }
  const and = where.AND as Prisma.ChatLogWhereInput[]

  if (from) {
    const d = new Date(`${from}T00:00:00`)
    if (!Number.isNaN(d.getTime())) and.push({ createdAt: { gte: d } })
  }
  if (to) {
    const d = new Date(`${to}T23:59:59.999`)
    if (!Number.isNaN(d.getTime())) and.push({ createdAt: { lte: d } })
  }
  if (q) {
    and.push({
      OR: [
        { question: { contains: q, mode: 'insensitive' } },
        { answer: { contains: q, mode: 'insensitive' } },
      ],
    })
  }
  const phoneWhere = phoneSessionWhere(phone)
  if (phoneWhere) and.push(phoneWhere)
  const tw = topicWhere(topic)
  if (tw) and.push(tw)
  const finalWhere = and.length ? where : {}

  const [total, items, allForStats] = await Promise.all([
    prisma.chatLog.count({ where: finalWhere }),
    prisma.chatLog.findMany({
      where: finalWhere,
      orderBy: { createdAt: 'desc' },
      skip,
      take: pageSize,
    }),
    prisma.chatLog.findMany({
      where: finalWhere,
      select: { question: true, answer: true },
      take: 2000,
    }),
  ])

  const topicStats: Record<string, number> = {
    turnos: 0,
    ortodoncia: 0,
    implantes: 0,
    pagos: 0,
    horarios: 0,
    urgencia: 0,
    errores: 0,
    general: 0,
  }

  for (const row of allForStats) {
    const key = classifyChatTopic(row.question, row.answer)
    topicStats[key] = (topicStats[key] ?? 0) + 1
  }

  return { total, page, pageSize, items, topicStats }
}

export type AgentChatContact = {
  sessionId: string
  label: string
  channel: 'whatsapp' | 'web' | 'otro'
  count: number
  lastAt: string
}

function contactLabel(sessionId: string): { label: string; channel: AgentChatContact['channel'] } {
  if (sessionId.startsWith('wa:')) {
    const num = sessionId.slice(3)
    return { label: `WhatsApp · ${num}`, channel: 'whatsapp' }
  }
  if (sessionId.startsWith('web:') || sessionId.startsWith('web-')) {
    return { label: `Web · ${sessionId}`, channel: 'web' }
  }
  return { label: sessionId, channel: 'otro' }
}

/** Números / sesiones que ya escribieron al agente (para el selector del historial). */
export async function listAgentChatContactsAction(limit = 200): Promise<AgentChatContact[]> {
  await requireRole('ADMIN')

  const rows = await prisma.chatLog.findMany({
    where: { sessionId: { not: null } },
    select: { sessionId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 5000,
  })

  const map = new Map<string, { count: number; lastAt: Date }>()
  for (const row of rows) {
    const id = row.sessionId?.trim()
    if (!id) continue
    const prev = map.get(id)
    if (!prev) {
      map.set(id, { count: 1, lastAt: row.createdAt })
    } else {
      prev.count += 1
      if (row.createdAt > prev.lastAt) prev.lastAt = row.createdAt
    }
  }

  return [...map.entries()]
    .map(([sessionId, meta]) => {
      const { label, channel } = contactLabel(sessionId)
      return {
        sessionId,
        label,
        channel,
        count: meta.count,
        lastAt: meta.lastAt.toISOString(),
      }
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
    .slice(0, Math.max(1, Math.min(500, limit)))
}
