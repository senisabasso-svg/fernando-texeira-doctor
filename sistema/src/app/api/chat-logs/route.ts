import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'

const TOPICS = {
  turnos: ['turno', 'agenda', 'cita', 'reserv', 'horario de atención'],
  ortodoncia: ['ortodoncia', 'bracket', 'brackets', 'alineador', 'frenos'],
  implantes: ['implante', 'implantes'],
  pagos: ['pago', 'pagos', 'precio', 'costo', 'cosalco', 'mercado pago', 'tarjeta'],
  horarios: ['horario', 'abre', 'cierr', 'lunes', 'martes', 'viernes'],
  urgencia: ['dolor', 'hinchaz', 'sangr', 'urgencia', 'infección', 'molesta'],
} as const

const createSchema = z.object({
  question: z.string().trim().min(1).max(4000),
  answer: z.string().trim().max(8000).optional(),
  sessionId: z.string().trim().max(120).optional(),
})

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function POST(req: Request) {
  const parsed = createSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return jsonCors(req, { error: 'Pregunta inválida' }, { status: 400 })
  }
  const log = await prisma.chatLog.create({
    data: {
      question: parsed.data.question,
      answer: parsed.data.answer,
      sessionId: parsed.data.sessionId,
    },
  })
  return jsonCors(req, { id: log.id }, { status: 201 })
}

function topicWhere(topic: string): Prisma.ChatLogWhereInput | null {
  if (!topic || topic === 'todos') return null
  if (topic === 'errores') return { answer: { startsWith: '[error]' } }
  const words = TOPICS[topic as keyof typeof TOPICS]
  if (!words) return null
  return {
    OR: words.flatMap((w) => [
      { question: { contains: w, mode: 'insensitive' as const } },
      { answer: { contains: w, mode: 'insensitive' as const } },
    ]),
  }
}

export async function GET(req: Request) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })

  const url = new URL(req.url)
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? 30) || 30))
  const skip = (page - 1) * pageSize
  const q = String(url.searchParams.get('q') ?? '').trim()
  const topic = String(url.searchParams.get('topic') ?? 'todos').trim()
  const from = String(url.searchParams.get('from') ?? '').trim()
  const to = String(url.searchParams.get('to') ?? '').trim()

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
  }

  for (const row of allForStats) {
    const text = `${row.question} ${row.answer ?? ''}`.toLowerCase()
    if ((row.answer ?? '').startsWith('[error]')) topicStats.errores += 1
    for (const [key, words] of Object.entries(TOPICS)) {
      if (words.some((w) => text.includes(w))) topicStats[key] += 1
    }
  }

  return jsonCors(req, { total, page, pageSize, items, topicStats })
}
