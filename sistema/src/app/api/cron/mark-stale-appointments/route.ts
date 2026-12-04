import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { markStaleScheduledUnregistered } from '@/lib/mark-stale-appointments'

export const dynamic = 'force-dynamic'

/** Cron diario: Bearer CRON_SECRET o ?secret= */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const auth = req.headers.get('authorization') || ''
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  const secret = process.env.CRON_SECRET || ''
  const ok = Boolean(secret) && (bearer === secret || url.searchParams.get('secret') === secret)
  if (!ok) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const result = await markStaleScheduledUnregistered(prisma)
  return NextResponse.json({ ok: true, ...result, cutoff: result.cutoff.toISOString() })
}

export async function POST(req: Request) {
  return GET(req)
}
