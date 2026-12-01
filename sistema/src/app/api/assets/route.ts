import { prisma } from '@/lib/prisma'
import { corsPreflight, jsonCors } from '@/lib/cors'
import { ensureSiteSeed } from '@/lib/site-seed'

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function GET(req: Request) {
  await ensureSiteSeed()
  const assets = await prisma.siteAsset.findMany({ orderBy: { sortOrder: 'asc' } })
  return jsonCors(req, { assets })
}
