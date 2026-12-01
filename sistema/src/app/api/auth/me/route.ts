import { corsPreflight, jsonCors } from '@/lib/cors'
import { verifySiteBearer } from '@/lib/site-auth'

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function GET(req: Request) {
  const admin = verifySiteBearer(req)
  if (!admin) {
    return jsonCors(req, { error: 'No autorizado' }, { status: 401 })
  }
  return jsonCors(req, { email: admin.email })
}
