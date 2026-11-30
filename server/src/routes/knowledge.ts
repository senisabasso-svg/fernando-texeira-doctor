import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../prisma.js'
import { requireAuth } from '../middleware/auth.js'
import {
  invalidateKnowledgeCache,
  matchKnowledgeChunks,
  slugifyTopic,
} from '../clinic/knowledgeStore.js'

export const knowledgeRouter = Router()

const channelEnum = z.enum(['ambos', 'web', 'whatsapp'])

const upsertSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  keywords: z.array(z.string().trim().min(1).max(60)).max(40),
  context: z.string().trim().min(10).max(12000),
  active: z.boolean().optional(),
  channel: channelEnum.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
})

knowledgeRouter.use(requireAuth)

const previewSchema = z.object({
  question: z.string().trim().min(1).max(500),
  channel: z.enum(['web', 'whatsapp']).optional(),
})

knowledgeRouter.post('/preview', async (req, res) => {
  const parsed = previewSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Pregunta inválida' })
    return
  }

  const matches = await matchKnowledgeChunks({
    question: parsed.data.question,
    channel: parsed.data.channel ?? 'web',
    limit: 5,
  })

  res.json({
    matches: matches.map((m) => ({
      id: m.chunk.id,
      slug: m.chunk.slug,
      topic: m.chunk.topic,
      score: m.score,
      channel: m.chunk.channel,
      contextPreview: m.chunk.context.slice(0, 280),
    })),
  })
})

knowledgeRouter.get('/', async (_req, res) => {
  const chunks = await prisma.knowledgeChunk.findMany({
    orderBy: [{ sortOrder: 'asc' }, { topic: 'asc' }],
  })
  res.json({ chunks })
})

knowledgeRouter.post('/', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos inválidos', detail: parsed.error.flatten() })
    return
  }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) {
    res.status(400).json({ error: 'Agregá al menos una palabra clave' })
    return
  }

  let slug = data.slug || slugifyTopic(data.topic)
  const exists = await prisma.knowledgeChunk.findUnique({ where: { slug } })
  if (exists) slug = `${slug}-${Date.now().toString(36)}`

  const chunk = await prisma.knowledgeChunk.create({
    data: {
      slug,
      topic: data.topic,
      keywords,
      context: data.context,
      active: data.active ?? true,
      channel: data.channel ?? 'ambos',
      sortOrder: data.sortOrder ?? 100,
    },
  })

  invalidateKnowledgeCache()
  res.status(201).json({ chunk })
})

knowledgeRouter.put('/:id', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos inválidos', detail: parsed.error.flatten() })
    return
  }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) {
    res.status(400).json({ error: 'Agregá al menos una palabra clave' })
    return
  }

  try {
    const chunk = await prisma.knowledgeChunk.update({
      where: { id: req.params.id },
      data: {
        topic: data.topic,
        keywords,
        context: data.context,
        active: data.active ?? true,
        channel: data.channel ?? 'ambos',
        sortOrder: data.sortOrder,
      },
    })
    invalidateKnowledgeCache()
    res.json({ chunk })
  } catch {
    res.status(404).json({ error: 'Ficha no encontrada' })
  }
})

knowledgeRouter.delete('/:id', async (req, res) => {
  try {
    await prisma.knowledgeChunk.delete({ where: { id: req.params.id } })
    invalidateKnowledgeCache()
    res.json({ ok: true })
  } catch {
    res.status(404).json({ error: 'Ficha no encontrada' })
  }
})
