import { corsPreflight, jsonCors } from '@/lib/cors'
import { hasGeminiKey } from '@/lib/gemini'

export async function OPTIONS(req: Request) {
  return corsPreflight(req)
}

export async function GET(req: Request) {
  return jsonCors(req, { ready: hasGeminiKey() })
}
