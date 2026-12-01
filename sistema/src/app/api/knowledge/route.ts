import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'
import { invalidateKnowledgeCache, slugifyTopic } from '@/clinic/knowledgeStore'
import { ensureSiteSeed } from '@/lib/site-seed'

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

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function GET(req: Request) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })
  await ensureSiteSeed()
  const chunks = await prisma.knowledgeChunk.findMany({
    orderBy: [{ sortOrder: 'asc' }, { topic: 'asc' }],
  })
  return jsonCors(req, { chunks })
}

export async function POST(req: Request) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })

  const parsed = upsertSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return jsonCors(req, { error: 'Datos inválidos', detail: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const keywords = [...new Set(data.keywords.map((k) => k.trim()).filter(Boolean))]
  if (!keywords.length) {
    return jsonCors(req, { error: 'Agregá al menos una palabra clave' }, { status: 400 })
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
  return jsonCors(req, { chunk }, { status: 201 })
}
