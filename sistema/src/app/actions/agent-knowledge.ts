'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { invalidateKnowledgeCache, matchKnowledgeChunks, slugifyTopic } from '@/clinic/knowledgeStore'

const channelEnum = z.enum(['ambos', 'web', 'whatsapp'])
const upsertSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  keywords: z.array(z.string().trim().min(1).max(60)).max(40),
  context: z.string().trim().min(10).max(12000),
  active: z.boolean().optional(),
  channel: channelEnum.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
})

export async function listKnowledgeChunksAction() {
  await requireRole('ADMIN')
  return prisma.knowledgeChunk.findMany({
    orderBy: [{ sortOrder: 'asc' }, { topic: 'asc' }],
  })
}

export async function createKnowledgeChunkAction(raw: unknown) {
  await requireRole('ADMIN')
  const parsed = upsertSchema.safeParse(raw)
  if (!parsed.success) return { ok: false as const, error: 'Datos inválidos' }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) return { ok: false as const, error: 'Agregá al menos una palabra clave' }

  let slug = slugifyTopic(data.topic)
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
  revalidatePath('/agente')
  revalidatePath('/agente/contexto')
  return { ok: true as const, chunk }
}

export async function updateKnowledgeChunkAction(id: string, raw: unknown) {
  await requireRole('ADMIN')
  if (!id) return { ok: false as const, error: 'Falta id' }
  const parsed = upsertSchema.safeParse(raw)
  if (!parsed.success) return { ok: false as const, error: 'Datos inválidos' }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) return { ok: false as const, error: 'Agregá al menos una palabra clave' }

  try {
    const chunk = await prisma.knowledgeChunk.update({
      where: { id },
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
    revalidatePath('/agente')
    revalidatePath('/agente/contexto')
    return { ok: true as const, chunk }
  } catch {
    return { ok: false as const, error: 'Ficha no encontrada' }
  }
}

export async function deleteKnowledgeChunkAction(id: string) {
  await requireRole('ADMIN')
  if (!id) return { ok: false as const, error: 'Falta id' }
  try {
    await prisma.knowledgeChunk.delete({ where: { id } })
    invalidateKnowledgeCache()
    revalidatePath('/agente')
    revalidatePath('/agente/contexto')
    return { ok: true as const }
  } catch {
    return { ok: false as const, error: 'Ficha no encontrada' }
  }
}

export async function previewKnowledgeAction(question: string, channel: 'web' | 'whatsapp' = 'web') {
  await requireRole('ADMIN')
  const q = question.trim()
  if (!q) return { ok: false as const, error: 'Escribí una pregunta' }

  const matches = await matchKnowledgeChunks({ question: q, channel, limit: 5 })
  return {
    ok: true as const,
    matches: matches.map((m) => ({
      id: m.chunk.id,
      slug: m.chunk.slug,
      topic: m.chunk.topic,
      score: m.score,
      channel: m.chunk.channel,
      contextPreview: m.chunk.context.slice(0, 280),
    })),
  }
}
