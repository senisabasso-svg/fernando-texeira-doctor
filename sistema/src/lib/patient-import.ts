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
  phone: 'phone',
  telefonofijo: 'phoneLandline',
  telefono_fijo: 'phoneLandline',
  phonelandline: 'phoneLandline',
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

  if (!mapping.includes('firstName') || !mapping.includes('lastName')) {
    errors.push('Faltan columnas obligatorias: nombre y apellido.')
    return { rows: [], errors }
  }

  const unknown = headerCells.filter((_, i) => mapping[i] == null && headerCells[i])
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

  const rows: PatientImportRow[] = []
  for (let r = 1; r < table.length; r++) {
    const line = table[r]!
    const obj = emptyRow()
    mapping.forEach((key, i) => {
      if (!key) return
      obj[key] = (line[i] ?? '').trim()
    })
    if (!obj.firstName && !obj.lastName && !obj.documentId && !obj.phone) continue
    rows.push(obj)
  }

  return { rows, errors }
}
