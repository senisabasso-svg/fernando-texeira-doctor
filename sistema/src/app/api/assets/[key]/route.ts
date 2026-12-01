import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function PUT(
  req: Request,
  ctx: { params: Promise<{ key: string }> },
) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })

  const { key } = await ctx.params
  const body = z.object({ url: z.string().url() }).safeParse(await req.json().catch(() => null))
  if (!body.success) {
    return jsonCors(req, { error: 'URL inválida' }, { status: 400 })
  }

  try {
    const asset = await prisma.siteAsset.update({
      where: { key },
      data: { url: body.data.url },
    })
    return jsonCors(req, { asset })
  } catch {
    return jsonCors(req, { error: 'Asset no encontrado' }, { status: 404 })
  }
}
