/**
 * Colores de tratamientos en agenda — paleta Fertex / consultorio.
 * Pedido: «Cambia color de los trat. en agenda. Dejar como tenemos.»
 */
export const FERTEX_CATEGORY_COLORS: Array<{ name: string; color: string; aliases?: string[] }> = [
  { name: 'Importante', color: '#00FF00' }, // verde · imp.
  { name: 'Profilaxis', color: '#FF0000' }, // rojo · pref/prof
  { name: 'Ortodoncia', color: '#00FFFF' }, // celeste · ost-control
  { name: 'Primera vez', color: '#FF751A' }, // naranja · 1ª vez
  { name: 'Cementado 1 vez', color: '#E600E6', aliases: ['Cementado'] }, // lila · cem 1ª vez
  { name: 'Cementado inferior', color: '#FF99FF' }, // rosa · cem inf
  { name: 'Contencion', color: '#00FA9A', aliases: ['Contención'] }, // verde agua
  { name: 'Recordatorio', color: '#DDA0DD' }, // lila claro
  { name: 'CIRUGÍA', color: '#008080', aliases: ['Cirugía', 'Cirugia'] }, // azul/teal Fertex
  // Solicitud staff: control ortodoncia + profilaxis juntos (color libre, no reusa la leyenda)
  {
    name: 'Orto + Profilaxis',
    color: '#F5C542', // amarillo/dorado
    aliases: [
      'Ortodoncia y profilaxis',
      'Control ortodoncia y profilaxis',
      'Orto y profilaxis',
    ],
  },
  { name: 'Retira Ortodoncia', color: '#7B68EE', aliases: ['Retira ortodoncia'] },
  { name: 'Carie', color: '#B0E0E6' },
  { name: 'Extracción', color: '#454545', aliases: ['Extraccion'] },
  { name: 'entrevista', color: '#9933FF', aliases: ['Entrevista'] },
  { name: 'Muela de juicio', color: '#8B4513' },
  { name: 'Tratamiento de conducto', color: '#248F24', aliases: ['TTC', 'TTc'] },
  { name: 'Prótesis', color: '#D2B48C' },
  { name: 'Corona', color: '#D87093' },
  { name: 'Blanqueamiento', color: '#5CD65C' },
]

/** Leyenda corta pedida a mano (inicio / agenda). */
export const AGENDA_COLOR_LEGEND = [
  { label: 'Importante', color: '#00FF00' },
  { label: 'Profilaxis', color: '#FF0000' },
  { label: 'Ortodoncia', color: '#00FFFF' },
  { label: '1ª vez', color: '#FF751A' },
  { label: 'Cem. 1ª vez', color: '#E600E6' },
  { label: 'Cem. inf.', color: '#FF99FF' },
  { label: 'Contención', color: '#00FA9A' },
  { label: 'Recordatorio', color: '#DDA0DD' },
  { label: 'Cirugía', color: '#008080' },
  { label: 'Orto + Profilaxis', color: '#F5C542' },
] as const

export function normalizeCategoryKey(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Mapa clave normalizada → color hex. */
export function buildCategoryColorLookup() {
  const map = new Map<string, string>()
  for (const row of FERTEX_CATEGORY_COLORS) {
    map.set(normalizeCategoryKey(row.name), row.color)
    for (const alias of row.aliases ?? []) {
      map.set(normalizeCategoryKey(alias), row.color)
    }
  }
  return map
}

export function colorForCategoryName(name: string): string | null {
  return buildCategoryColorLookup().get(normalizeCategoryKey(name)) ?? null
}

/** Texto legible sobre el color sólido del turno (estilo Fertex). */
export function contrastTextOn(hex: string): '#0f172a' | '#ffffff' {
  const raw = hex.replace('#', '')
  if (raw.length !== 6) return '#0f172a'
  const r = parseInt(raw.slice(0, 2), 16)
  const g = parseInt(raw.slice(2, 4), 16)
  const b = parseInt(raw.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62 ? '#0f172a' : '#ffffff'
}
