/**
 * Importa datos Fertex (solo lectura exportados) a la DB local del sistema.
 * Uso (desde sistema/): npx tsx scripts/import-fertex.ts
 */
import { PrismaClient, AppointmentStatus } from '@prisma/client'
import fs from 'node:fs'
import path from 'node:path'
import { colorForCategoryName } from '../src/lib/appointment-category-colors'

const prisma = new PrismaClient()

const DATA = path.resolve(__dirname, '../../scripts/fertex-data')

const FALLBACK_CATEGORY_COLORS = [
  '#FF751A',
  '#9933FF',
  '#FF0000',
  '#B0E0E6',
  '#454545',
  '#8B4513',
  '#008080',
  '#00FFFF',
  '#7B68EE',
  '#00FA9A',
  '#E600E6',
  '#248F24',
  '#D2B48C',
  '#D87093',
  '#5CD65C',
  '#4169E1',
  '#FF69B4',
  '#20B2AA',
  '#CD853F',
  '#6A5ACD',
  '#DC143C',
  '#2E8B57',
  '#FF8C00',
]

function readJson<T>(name: string): T {
  const p = path.join(DATA, name)
  const raw = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')
  return JSON.parse(raw) as T
}

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  if (parts.length === 0) return { firstName: 'Paciente', lastName: '—' }
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '—' }
  // Padrón fertex: Apellido + Nombre(s)
  return { lastName: parts[0]!, firstName: parts.slice(1).join(' ') }
}

function normalizePhone(raw?: string | null) {
  if (!raw) return null
  const digits = String(raw).replace(/\D/g, '')
  if (!digits) return null
  return digits
}

function parseBirthdate(raw?: string | null) {
  if (!raw || raw === '0' || raw === '00-00-0000') return null
  // DD-MM-YYYY or DD/MM/YYYY
  const m = String(raw).trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
  if (!m) return null
  const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

function parseMoney(raw?: string | null) {
  if (!raw) return null
  const n = Number(String(raw).replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

function normKey(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function wipeClinical() {
  console.log('[wipe] clinical tables…')
  await prisma.patientMedia.deleteMany()
  await prisma.paymentItem.deleteMany()
  await prisma.payment.deleteMany()
  await prisma.appointment.deleteMany()
  await prisma.clinicalNote.deleteMany()
  await prisma.patient.deleteMany()
  await prisma.expense.deleteMany()
  await prisma.procedure.deleteMany()
  await prisma.appointmentCategory.deleteMany()
  // no tocamos users / settings / knowledge / whatsapp
  console.log('[wipe] ok')
}

async function main() {
  const doctor =
    (await prisma.user.findFirst({
      where: { role: 'DOCTOR', isActive: true, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    })) ||
    (await prisma.user.findFirst({
      where: { role: 'ADMIN', isActive: true, deletedAt: null },
    }))

  if (!doctor) throw new Error('No hay doctor/admin activo para asignar pacientes')

  console.log('[import] doctor=', doctor.email, doctor.name)

  await wipeClinical()

  // ── Categorías ──────────────────────────────────────────────
  type CatFile = { tables: Array<{ rows: Array<{ Nombre?: string }> }> }
  const catFile = readJson<CatFile>('fertex-categories.json')
  const catNames = (catFile.tables?.[0]?.rows || [])
    .map((r) => (r.Nombre || '').trim())
    .filter((n) => n && !/^color/i.test(n))

  const categoryByName = new Map<string, number>()
  for (let i = 0; i < catNames.length; i++) {
    const name = catNames[i]!
    const color =
      colorForCategoryName(name) ?? FALLBACK_CATEGORY_COLORS[i % FALLBACK_CATEGORY_COLORS.length]!
    const row = await prisma.appointmentCategory.create({
      data: { name, color, isActive: true },
    })
    categoryByName.set(normKey(name), row.id)
  }
  console.log('[import] categories=', categoryByName.size)

  // ── Procedimientos ──────────────────────────────────────────
  type ProcFile = {
    tables: Array<{
      rows: Array<{ Procedimientos?: string; Descripción?: string; Cantidad?: string }>
    }>
  }
  const procFile = readJson<ProcFile>('fertex-procedures.json')
  const procRows = procFile.tables?.[0]?.rows || []
  let procCount = 0
  for (const r of procRows) {
    const name = (r.Descripción || r.Procedimientos || '').trim()
    if (!name) continue
    const price = parseMoney(r.Cantidad) ?? 0
    await prisma.procedure.create({
      data: {
        name,
        description: (r.Procedimientos || '').trim() || null,
        price,
        isActive: true,
      },
    })
    procCount++
  }
  console.log('[import] procedures=', procCount)

  // ── Pacientes ───────────────────────────────────────────────
  type CleanPatient = {
    id: string
    patient_id: string
    name: string
    phone: string
    phone2: string
    pendiente: string
  }
  type DetailPatient = {
    id: string
    name: string
    phone?: string | null
    phone2?: string | null
    address?: string | null
    cedule?: string | null
    birthdate?: string | null
    email?: string | null
    ocupation?: string | null
    motivation?: string | null
    income?: string | null
  }

  const clean = readJson<{ patients: CleanPatient[] }>('fertex-patients-clean.json')
  let details: DetailPatient[] = []
  if (fs.existsSync(path.join(DATA, 'fertex-patient-details-partial.json'))) {
    details = readJson<{ patients: DetailPatient[] }>('fertex-patient-details-partial.json').patients || []
  }
  const detailById = new Map(details.map((d) => [String(d.id), d]))

  const patientDbByFertexId = new Map<string, number>()
  const patientDbByName = new Map<string, number>()

  let created = 0
  let skipped = 0
  for (const p of clean.patients) {
    const d = detailById.get(String(p.id))
    const fullName = (d?.name || p.name || '').trim()
    if (!fullName) {
      skipped++
      continue
    }
    const { firstName, lastName } = splitName(fullName)
    const phone = normalizePhone(d?.phone || p.phone)
    const phoneLandline = normalizePhone(d?.phone2 || p.phone2)
    let documentId = (d?.cedule || '').trim()
    if (!documentId || documentId === '0') documentId = ''
    // evitar colisiones de cédula vacía / basura
    if (documentId) {
      const exists = await prisma.patient.findFirst({
        where: { documentId, deletedAt: null },
        select: { id: true },
      })
      if (exists) documentId = ''
    }

    const notesParts = [
      `fertexId:${p.id}`,
      p.patient_id ? `historia:${p.patient_id}` : '',
      p.pendiente && p.pendiente !== '0' ? `saldoFertex:${p.pendiente}` : '',
    ].filter(Boolean)

    const emailRaw = (d?.email || '').trim()
    const email = !emailRaw || emailRaw === '0' ? null : emailRaw

    try {
      const row = await prisma.patient.create({
        data: {
          firstName,
          lastName,
          documentId: documentId || null,
          birthDate: parseBirthdate(d?.birthdate),
          phone,
          phoneLandline,
          email,
          address: (d?.address || '').trim() || null,
          occupation: (d?.ocupation || '').trim() || null,
          consultReason: (d?.motivation || '').trim() || null,
          referralSource: (d?.income || '').trim() || null,
          notes: notesParts.join(' · '),
          doctorId: doctor.id,
        },
      })
      patientDbByFertexId.set(String(p.id), row.id)
      patientDbByName.set(normKey(fullName), row.id)
      created++
      if (created % 500 === 0) console.log('[import] patients…', created)
    } catch (err) {
      skipped++
      console.warn('[import] patient skip', p.id, fullName, err)
    }
  }
  console.log('[import] patients created=', created, 'skipped=', skipped)

  // ── Turnos ──────────────────────────────────────────────────
  type Appt = {
    id: string
    title: string
    start: string
    end: string
    color?: string
  }
  const apptFile = readJson<{ appointments: Appt[] }>('fertex-appointments.json')
  let apptOk = 0
  let apptSkip = 0

  for (const a of apptFile.appointments) {
    const start = new Date(a.start)
    const end = new Date(a.end)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      apptSkip++
      continue
    }
    // descartar fechas absurdas (ej. año 2121 basura) fuera de rango útil
    const y = start.getFullYear()
    if (y < 2015 || y > 2035) {
      apptSkip++
      continue
    }

    const title = (a.title || '').trim()
    const dash = title.indexOf(' - ')
    const patientName = dash >= 0 ? title.slice(0, dash).trim() : title
    const categoryName = dash >= 0 ? title.slice(dash + 3).trim() : ''
    const patientId = patientDbByName.get(normKey(patientName))
    if (!patientId) {
      apptSkip++
      continue
    }

    const categoryId = categoryName ? categoryByName.get(normKey(categoryName)) ?? null : null
    const isImportant = /importante/i.test(categoryName) || /importante/i.test(title)

    try {
      await prisma.appointment.create({
        data: {
          patientId,
          doctorId: doctor.id,
          categoryId,
          title: categoryName || title,
          startsAt: start,
          endsAt: end,
          status: AppointmentStatus.SCHEDULED,
          isImportant,
          notes: `fertexApptId:${a.id}`,
        },
      })
      apptOk++
      if (apptOk % 500 === 0) console.log('[import] appointments…', apptOk)
    } catch {
      apptSkip++
    }
  }
  console.log('[import] appointments ok=', apptOk, 'skip=', apptSkip)

  const summary = {
    patients: await prisma.patient.count(),
    appointments: await prisma.appointment.count(),
    procedures: await prisma.procedure.count(),
    categories: await prisma.appointmentCategory.count(),
  }
  console.log('[import] DONE', summary)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
