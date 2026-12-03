import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Verifica X-Hub-Signature-256 de Meta Cloud API sobre el body crudo.
 * Formato del header: `sha256=<hex>`.
 */
export function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  appSecret: string,
): boolean {
  const header = (signatureHeader ?? '').trim()
  const secret = appSecret.trim()
  if (!header || !secret || !header.startsWith('sha256=')) return false

  const expected = `sha256=${createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')}`
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
