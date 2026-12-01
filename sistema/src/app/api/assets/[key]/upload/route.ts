import path from 'node:path'
import fs from 'node:fs/promises'
import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'
import { siteEnv } from '@/lib/site-env'

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ key: string }> },
) {
  const admin = verifySiteBearer(req)
  if (!admin) return jsonCors(req, { error: 'No autorizado' }, { status: 401 })

  const { key } = await ctx.params
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    return jsonCors(req, { error: 'Falta el archivo' }, { status: 400 })
  }
  if (!file.type.startsWith('image/')) {
    return jsonCors(req, { error: 'Solo se permiten imágenes' }, { status: 400 })
  }
  if (file.size > 8 * 1024 * 1024) {
    return jsonCors(req, { error: 'Archivo demasiado grande' }, { status: 400 })
  }

  const uploadRoot = path.resolve(process.cwd(), 'public', siteEnv.uploadsDir)
  await fs.mkdir(uploadRoot, { recursive: true })
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const filename = `${Date.now()}-${safe}`
  const buf = Buffer.from(await file.arrayBuffer())
  await fs.writeFile(path.join(uploadRoot, filename), buf)

  const base = siteEnv.publicBaseUrl.replace(/\/$/, '') || new URL(req.url).origin
  const url = `${base}/${siteEnv.uploadsDir}/${filename}`

  try {
    const asset = await prisma.siteAsset.update({
      where: { key },
      data: { url },
    })
    return jsonCors(req, { asset })
  } catch {
    return jsonCors(req, { error: 'Asset no encontrado' }, { status: 404 })
  }
}
