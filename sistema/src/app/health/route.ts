import { NextResponse } from 'next/server'
import { hasGeminiKey } from '@/lib/gemini'

/** Alias del health Express (`/health`) para no romper el healthcheck de Railway. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    gemini: hasGeminiKey(),
    service: 'sistema-unified',
  })
}
