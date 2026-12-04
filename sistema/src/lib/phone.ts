/** Normaliza teléfonos Uruguay / WhatsApp a formas buscables. */

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

/** Preferencia local: 09xxxxxxxx */
export function normalizeUyPhone(raw?: string | null): string | null {
  if (!raw?.trim()) return null
  let d = digitsOnly(raw)
  if (!d) return null

  if (d.startsWith('598')) d = d.slice(3)
  // Celular UY: 9xxxxxxx (8) → 09xxxxxxx. No tocar 9 dígitos que ya traen 0.
  if (d.length === 8 && d.startsWith('9')) d = `0${d}`
  return d
}

export function phoneSearchVariants(raw?: string | null): string[] {
  const local = normalizeUyPhone(raw)
  if (!local) return []
  const noZero = local.startsWith('0') ? local.slice(1) : local
  const with598 = local.startsWith('0') ? `598${local.slice(1)}` : `598${local}`
  return Array.from(new Set([local, noZero, with598, `+${with598}`]))
}

/** True si ambos normalizan al mismo celular UY. */
export function phonesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeUyPhone(a)
  const nb = normalizeUyPhone(b)
  return Boolean(na && nb && na === nb)
}
