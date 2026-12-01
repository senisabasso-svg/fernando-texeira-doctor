import jwt from 'jsonwebtoken'
import { siteEnv } from './site-env'

export type SiteAuthPayload = { sub: string; email: string }

export function verifySiteBearer(req: Request): SiteAuthPayload | null {
  const header = req.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  try {
    return jwt.verify(header.slice(7), siteEnv.jwtSecret) as SiteAuthPayload
  } catch {
    return null
  }
}

export function signSiteToken(payload: SiteAuthPayload) {
  return jwt.sign(payload, siteEnv.jwtSecret, { expiresIn: '7d' })
}
