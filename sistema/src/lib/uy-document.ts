import { digitsOnly } from '@/lib/phone'

/** Valida dígito verificador de cédula uruguaya (7–8 dígitos). */
export function normalizeUyDocument(raw?: string | null): string | null {
  if (!raw?.trim()) return null
  const d = digitsOnly(raw)
  if (!d) return null
  return d.replace(/^0+/, '') || '0'
}

export function isValidUyDocument(raw?: string | null): boolean {
  const d = digitsOnly(raw || '')
  if (d.length < 7 || d.length > 8) return false
  const padded = d.padStart(8, '0')
  const body = padded.slice(0, 7).split('').map(Number)
  const check = Number(padded[7])
  const factors = [2, 9, 8, 7, 6, 3, 4]
  let sum = 0
  for (let i = 0; i < 7; i++) sum += body[i]! * factors[i]!
  const mod = sum % 10
  const expected = mod === 0 ? 0 : 10 - mod
  return check === expected
}

export function assertValidUyDocument(raw?: string | null) {
  if (!raw?.trim()) return
  if (!isValidUyDocument(raw)) {
    throw new Error('Cédula inválida (revisá el número y el dígito verificador).')
  }
}
