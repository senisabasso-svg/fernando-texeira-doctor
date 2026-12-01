import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'
import { invalidateKnowledgeCache } from '@/clinic/knowledgeStore'

const channelEnum = z.enum(['ambos', 'web', 'whatsapp'])
const upsertSchema = z.object({
  topic: z.string().trim().min(2).max(120),
  keywords: z.array(z.string().trim().min(1).max(60)).max(40),
  context: z.string().trim().min(10).max(12000),
  active: z.boolean().optional(),
  channel: channelEnum.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
})

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })
  const { id } = await ctx.params

  const parsed = upsertSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return jsonCors(req, { error: 'Datos inválidos', detail: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) {
    return jsonCors(req, { error: 'Agregá al menos una palabra clave' }, { status: 400 })
  }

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
    return jsonCors(req, { chunk })
  } catch {
    return jsonCors(req, { error: 'Ficha no encontrada' }, { status: 404 })
  }
}

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })
  const { id } = await ctx.params
  try {
    await prisma.knowledgeChunk.delete({ where: { id } })
    invalidateKnowledgeCache()
    return jsonCors(req, { ok: true })
  } catch {
    return jsonCors(req, { error: 'Ficha no encontrada' }, { status: 404 })
  }
}
