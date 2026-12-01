import { NextResponse } from 'next/server'
import { hasGeminiKey } from '@/lib/gemini'

export async function GET() {
  return NextResponse.json({
    ok: true,
    gemini: hasGeminiKey(),
    service: 'sistema-unified',
  })
}
