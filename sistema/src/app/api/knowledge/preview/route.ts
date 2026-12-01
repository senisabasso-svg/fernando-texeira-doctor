import { z } from 'zod'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'
import { matchKnowledgeChunks } from '@/clinic/knowledgeStore'
import { ensureSiteSeed } from '@/lib/site-seed'

const previewSchema = z.object({
  question: z.string().trim().min(1).max(500),
  channel: z.enum(['web', 'whatsapp']).optional(),
})

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function POST(req: Request) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })
  await ensureSiteSeed()

  const parsed = previewSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return jsonCors(req, { error: 'Pregunta inválida' }, { status: 400 })
  }

  const matches = await matchKnowledgeChunks({
    question: parsed.data.question,
    channel: parsed.data.channel ?? 'web',
    limit: 5,
  })

  return jsonCors(req, {
    matches: matches.map((m) => ({
      id: m.chunk.id,
      slug: m.chunk.slug,
      topic: m.chunk.topic,
      score: m.score,
      channel: m.chunk.channel,
      contextPreview: m.chunk.context.slice(0, 280),
    })),
  })
}
