import { digitsOnly, normalizeUyPhone } from '@/lib/phone'

/**
 * Parte teléfonos concatenados (celular+fijo) típicos de la migración Fertex.
 * Celular UY: 09xxxxxxxx (9 dígitos con 0). Fijo Salto: 47xxxxxx / 473xxxxx.
 */
export function splitConcatenatedPhone(raw?: string | null): {
  phone: string | null
  phoneLandline: string | null
  changed: boolean
} {
  const original = raw?.trim() || null
  if (!original) return { phone: null, phoneLandline: null, changed: false }

  const d = digitsOnly(original)
  const mobile = normalizeUyPhone(original)
  if (mobile && d.length <= 11) {
    return { phone: mobile, phoneLandline: null, changed: mobile !== original }
  }

  // 17–18 dígitos: 598 + 9 + 8, o 9+8, o 8+9
  let rest = d.startsWith('598') ? d.slice(3) : d

  function takeMobile(s: string): { mobile: string | null; rest: string } {
    // 09xxxxxxxx
    if (s.startsWith('09') && s.length >= 9) {
      return { mobile: s.slice(0, 9), rest: s.slice(9) }
    }
    // 9xxxxxxxx sin 0
    if (s.startsWith('9') && s.length >= 8) {
      const m = normalizeUyPhone(s.slice(0, 8))
      return { mobile: m, rest: s.slice(8) }
    }
    return { mobile: null, rest: s }
  }

  function takeLandline(s: string): { landline: string | null; rest: string } {
    if (/^4\d{7}/.test(s)) {
      return { landline: s.slice(0, 8), rest: s.slice(8) }
    }
    return { landline: null, rest: s }
  }

  let phone: string | null = null
  let phoneLandline: string | null = null

  // Probar móvil primero, luego fijo
  {
    const m = takeMobile(rest)
    if (m.mobile) {
      phone = m.mobile
      rest = m.rest
      const l = takeLandline(rest)
      phoneLandline = l.landline
      rest = l.rest
    } else {
      const l = takeLandline(rest)
      if (l.landline) {
        phoneLandline = l.landline
        rest = l.rest
        const m2 = takeMobile(rest)
        phone = m2.mobile
        rest = m2.rest
      }
    }
  }

  if (!phone && !phoneLandline) {
    return { phone: normalizeUyPhone(original), phoneLandline: null, changed: false }
  }

  const changed =
    phone !== original || Boolean(phoneLandline) || (phone != null && phone !== original)
  return { phone, phoneLandline, changed: true }
}
