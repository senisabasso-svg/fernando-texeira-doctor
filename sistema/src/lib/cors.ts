import { NextResponse } from 'next/server'
import { siteEnv } from './site-env'

function allowedOrigin(requestOrigin: string | null): string | null {
  if (!requestOrigin) return null
  if (siteEnv.corsOrigin === '*') return requestOrigin
  const list = siteEnv.corsOrigin.split(',').map((s) => s.trim())
  return list.includes(requestOrigin) ? requestOrigin : list[0] ?? null
}

export function withCors(req: Request, res: NextResponse) {
  const origin = allowedOrigin(req.headers.get('origin'))
  if (origin) {
    res.headers.set('Access-Control-Allow-Origin', origin)
    res.headers.set('Vary', 'Origin')
    res.headers.set('Access-Control-Allow-Credentials', 'true')
  }
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  return res
}

export function corsPreflight(req: Request) {
  return withCors(req, new NextResponse(null, { status: 204 }))
}

export function jsonCors(req: Request, body: unknown, init?: ResponseInit) {
  return withCors(req, NextResponse.json(body, init))
}
