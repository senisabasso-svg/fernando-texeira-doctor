/** Normaliza para unicidad: minúsculas, sin acentos, espacios colapsados. */
export function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

export function namesMatchNormalized(a: string, b: string): boolean {
  return normalizeKey(a) === normalizeKey(b)
}
