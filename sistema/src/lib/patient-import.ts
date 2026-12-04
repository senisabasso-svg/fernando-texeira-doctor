/** Columnas del CSV de importación masiva de pacientes. */

export const PATIENT_IMPORT_COLUMNS = [
  { key: 'firstName', header: 'nombre', required: true, hint: 'Obligatorio' },
  { key: 'lastName', header: 'apellido', required: true, hint: 'Obligatorio' },
  { key: 'documentId', header: 'cedula', required: false, hint: 'Única si se informa' },
  { key: 'birthDate', header: 'fechaNacimiento', required: false, hint: 'YYYY-MM-DD' },
  { key: 'phone', header: 'telefono', required: false, hint: 'Celular' },
  { key: 'phoneLandline', header: 'telefonoFijo', required: false, hint: '' },
  { key: 'email', header: 'email', required: false, hint: '' },
  { key: 'address', header: 'direccion', required: false, hint: '' },
  { key: 'occupation', header: 'ocupacion', required: false, hint: '' },
  { key: 'consultReason', header: 'motivoConsulta', required: false, hint: '' },
  { key: 'referralSource', header: 'referidoPor', required: false, hint: '' },
  { key: 'notes', header: 'notas', required: false, hint: '' },
  { key: 'imageUrl', header: 'fotoUrl', required: false, hint: 'URL https://…' },
  { key: 'doctorEmail', header: 'doctorEmail', required: false, hint: 'Email del doctor; si vacío usa el default' },
] as const

export type PatientImportColumnKey = (typeof PATIENT_IMPORT_COLUMNS)[number]['key']

export type PatientImportRow = Record<PatientImportColumnKey, string>

const ALIASES: Record<string, PatientImportColumnKey> = {
  nombre: 'firstName',
  firstname: 'firstName',
  first_name: 'firstName',
  name: 'firstName',
  apellido: 'lastName',
  lastname: 'lastName',
  last_name: 'lastName',
  cedula: 'documentId',
  documento: 'documentId',
  documentid: 'documentId',
  document_id: 'documentId',
  fechanacimiento: 'birthDate',
  fecha_nacimiento: 'birthDate',
  birthdate: 'birthDate',
  birth_date: 'birthDate',
  telefono: 'phone',
  celular: 'phone',
  celular_e164: 'phone',
  phone: 'phone',
  telefonofijo: 'phoneLandline',
  telefono_fijo: 'phoneLandline',
  phonelandline: 'phoneLandline',
  // nombre completo del padrón (si no hay columna apellido, se parte después)
  nombrecompleto: 'firstName',
  nombre_completo: 'firstName',
  fullname: 'firstName',
  email: 'email',
  correo: 'email',
  direccion: 'address',
  address: 'address',
  ocupacion: 'occupation',
  occupation: 'occupation',
  motivoconsulta: 'consultReason',
  motivo_consulta: 'consultReason',
  consultreason: 'consultReason',
  referidopor: 'referralSource',
  referido_por: 'referralSource',
  referralsource: 'referralSource',
  notas: 'notes',
  notes: 'notes',
  fotourl: 'imageUrl',
  foto_url: 'imageUrl',
  imageurl: 'imageUrl',
  image_url: 'imageUrl',
  doctoremail: 'doctorEmail',
  doctor_email: 'doctorEmail',
  doctor: 'doctorEmail',
}

export function patientImportTemplateCsv(): string {
  const headers = PATIENT_IMPORT_COLUMNS.map((c) => c.header).join(',')
  const example = [
    'Juan',
    'Pérez',
    '12345678',
    '1990-05-12',
    '099123456',
    '',
    'juan@email.com',
    'Uruguay 100',
    'Comerciante',
    'Dolor de muela',
    'Instagram',
    'Paciente nuevo',
    '',
    'doctor@consultorio.local',
  ]
    .map(csvEscape)
    .join(',')
  return `${headers}\n${example}\n`
}

function csvEscape(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

/** Parser CSV simple con comillas. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  const pushCell = () => {
    row.push(cell)
    cell = ''
  }
  const pushRow = () => {
    // Ignorar filas totalmente vacías
    if (row.some((c) => c.trim())) rows.push(row)
    row = []
  }

  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    const next = src[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      pushCell()
      continue
    }
    if (ch === '\n') {
      pushCell()
      pushRow()
      continue
    }
    if (ch === '\r') continue
    cell += ch
  }
  pushCell()
  pushRow()
  return rows
}

export function mapCsvToPatientRows(text: string): {
  rows: PatientImportRow[]
  errors: string[]
} {
  const errors: string[] = []
  const table = parseCsv(text)
  if (!table.length) return { rows: [], errors: ['El archivo está vacío.'] }

  const headerCells = table[0]!.map((h) => h.trim())
  const mapping: Array<PatientImportColumnKey | null> = headerCells.map((h) => {
    const key = ALIASES[h.toLowerCase().replace(/\s+/g, '')]
    return key ?? null
  })

  const hasFirst = mapping.includes('firstName')
  const hasLast = mapping.includes('lastName')
  if (!hasFirst && !hasLast) {
    errors.push('Falta columna de nombre (nombre / apellido / nombrecompleto).')
    return { rows: [], errors }
  }

  // Índices auxiliares del padrón consolidado (no son campos Patient).
  const historiaIdx = headerCells.findIndex(
    (h) => ['nro_historia', 'nrohistoria', 'historia'].includes(h.toLowerCase().replace(/\s+/g, '')),
  )
  const idIdx = headerCells.findIndex((h) => h.toLowerCase() === 'id')
  const saldoIdx = headerCells.findIndex((h) =>
    ['saldo_pendiente', 'saldo'].includes(h.toLowerCase().replace(/\s+/g, '')),
  )
  const cel2Idx = headerCells.findIndex((h) =>
    ['celular_2', 'celular2'].includes(h.toLowerCase().replace(/\s+/g, '')),
  )

  const unknown = headerCells.filter((_, i) => {
    if (mapping[i] != null) return false
    const h = headerCells[i]!.toLowerCase().replace(/\s+/g, '')
    return !['id', 'ids_fusionados', 'nro_historia', 'nrohistoria', 'historia', 'historias_alternativas', 'celular_e164', 'celular_2', 'celular2', 'saldo_pendiente', 'saldo', 'calidad_contacto', 'estado', 'telefono_original'].includes(h)
  })
  if (unknown.length) {
    errors.push(`Columnas no reconocidas (se ignoran): ${unknown.join(', ')}`)
  }

  const emptyRow = (): PatientImportRow => ({
    firstName: '',
    lastName: '',
    documentId: '',
    birthDate: '',
    phone: '',
    phoneLandline: '',
    email: '',
    address: '',
    occupation: '',
    consultReason: '',
    referralSource: '',
    notes: '',
    imageUrl: '',
    doctorEmail: '',
  })

  /** Padrón tipo "Abarno Camila" = Apellido + Nombre(s). */
  function splitFullName(full: string): { firstName: string; lastName: string } {
    const parts = full.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean)
    if (parts.length === 0) return { firstName: 'Paciente', lastName: '—' }
    if (parts.length === 1) return { firstName: parts[0]!, lastName: '—' }
    return { lastName: parts[0]!, firstName: parts.slice(1).join(' ') }
  }

  const rows: PatientImportRow[] = []
  for (let r = 1; r < table.length; r++) {
    const line = table[r]!
    const obj = emptyRow()
    mapping.forEach((key, i) => {
      if (!key) return
      // Si hay varias columnas de teléfono, no pises un valor ya cargado con vacío.
      if ((key === 'phone' || key === 'phoneLandline') && obj[key] && !(line[i] ?? '').trim()) return
      if ((key === 'phone' || key === 'phoneLandline') && obj[key] && (line[i] ?? '').trim()) {
        // Preferí el primer teléfono no vacío; si ya hay, dejalo.
        return
      }
      obj[key] = (line[i] ?? '').trim()
    })

    // Si no vino apellido separado, partir el "nombre" completo del padrón.
    if (!hasLast || !obj.lastName) {
      const full = [obj.lastName, obj.firstName].filter(Boolean).join(' ').trim() || obj.firstName
      if (full) {
        const split = splitFullName(full)
        obj.firstName = split.firstName
        obj.lastName = split.lastName
      }
    }

    const extraNotes: string[] = []
    if (historiaIdx >= 0 && (line[historiaIdx] ?? '').trim()) {
      extraNotes.push(`Historia: ${(line[historiaIdx] ?? '').trim()}`)
    }
    if (idIdx >= 0 && (line[idIdx] ?? '').trim()) {
      extraNotes.push(`ID padrón: ${(line[idIdx] ?? '').trim()}`)
    }
    if (saldoIdx >= 0 && (line[saldoIdx] ?? '').trim() && (line[saldoIdx] ?? '').trim() !== '0') {
      extraNotes.push(`Saldo export: ${(line[saldoIdx] ?? '').trim()}`)
    }
    if (cel2Idx >= 0 && (line[cel2Idx] ?? '').trim()) {
      extraNotes.push(`Celular 2: ${(line[cel2Idx] ?? '').trim()}`)
    }
    if (extraNotes.length) {
      obj.notes = [obj.notes, ...extraNotes].filter(Boolean).join(' · ')
    }

    // Evitar concatenar celular+fijo en un solo campo (BUG-05).
    if (obj.phone && obj.phone.replace(/\D/g, '').length > 11) {
      const digits = obj.phone.replace(/\D/g, '')
      const rest = digits.startsWith('598') ? digits.slice(3) : digits
      if (rest.startsWith('09') && rest.length >= 17) {
        obj.phone = rest.slice(0, 9)
        if (!obj.phoneLandline) obj.phoneLandline = rest.slice(9, 17)
      } else if (rest.startsWith('9') && rest.length >= 16) {
        obj.phone = `0${rest.slice(0, 8)}`
        if (!obj.phoneLandline) obj.phoneLandline = rest.slice(8, 16)
      }
    }

    if (!obj.firstName && !obj.lastName && !obj.documentId && !obj.phone) continue
    if (!obj.firstName?.trim()) {
      errors.push(`Fila sin nombre: se omitió (doc=${obj.documentId || '—'})`)
      continue
    }
    if (!obj.lastName?.trim() || obj.lastName.trim() === '—') {
      errors.push(`Fila sin apellido real: se omitió (${obj.firstName})`)
      continue
    }
    rows.push(obj)
  }

  return { rows, errors }
}
