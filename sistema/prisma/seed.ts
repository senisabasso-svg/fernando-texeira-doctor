import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { DEFAULT_ASSETS } from '../src/lib/default-assets'
import { DEFAULT_KNOWLEDGE } from '../src/clinic/defaultKnowledge'
import {
  isInsecureSecret,
  isProductionRuntime,
  resolveSeedAdminPassword,
  siteEnv,
} from '../src/lib/site-env'

const prisma = new PrismaClient()

const APPOINTMENT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: 'Primera vez', color: '#FF751A' },
  { name: 'Entrevista', color: '#9933FF' },
  { name: 'Profilaxis', color: '#FF0000' },
  { name: 'Carie', color: '#B0E0E6' },
  { name: 'Extracción', color: '#454545' },
  { name: 'Muela de juicio', color: '#8B4513' },
  { name: 'Cirugía', color: '#008080' },
  { name: 'Ortodoncia', color: '#00FFFF' },
  { name: 'Retira ortodoncia', color: '#7B68EE' },
  { name: 'Contención', color: '#00FA9A' },
  { name: 'Cementado', color: '#E600E6' },
  { name: 'Tratamiento de conducto', color: '#248F24' },
  { name: 'Prótesis', color: '#D2B48C' },
  { name: 'Corona', color: '#D87093' },
  { name: 'Blanqueamiento', color: '#5CD65C' },
]

const PROCEDURES = [
  'Ortodoncia mensual',
  'Ortodoncia autoligante',
  'Corona',
  'Resina',
  'Placa neuromiorrelajante',
  'Prótesis',
  'Profilaxis',
  'Muela de juicio',
  'Tratamiento de conducto',
  'Blanqueamiento interno',
  'Extracción',
]

const EXPENSE_CATEGORIES = [
  'Alquiler',
  'Luz',
  'Agua',
  'Internet y telefonía',
  'Insumos odontológicos',
  'Laboratorio',
  'Sueldos',
  'Publicidad',
  'Impuestos',
  'Mantenimiento',
  'Otros',
]

async function ensureUser(input: {
  email: string
  name: string
  role: Role
  password: string
  specialty?: string
  licenseId?: string
  phone?: string
  allowCreateInProduction: boolean
}) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } })
  if (existing) return existing

  if (isProductionRuntime() && !input.allowCreateInProduction) {
    console.warn(`[seed] Skip create ${input.email} en producción (sin passwords demo).`)
    return null
  }
  if (isProductionRuntime() && isInsecureSecret(input.password)) {
    throw new Error(`[seed] Password inseguro para crear ${input.email} en producción`)
  }

  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, 12),
      name: input.name,
      role: input.role,
      specialty: input.specialty,
      licenseId: input.licenseId,
      phone: input.phone,
      isActive: true,
    },
  })
}

async function main() {
  // En Railway el seed corre en cada start: si el ADMIN ya existe, no exigir password de seed.
  const existingAdmin = await prisma.user.findUnique({
    where: { email: 'admin@consultorio.local' },
  })
  const admin =
    existingAdmin ??
    (await ensureUser({
      email: 'admin@consultorio.local',
      name: 'Administrador',
      role: Role.ADMIN,
      password: resolveSeedAdminPassword(),
      allowCreateInProduction: true,
    }))
  if (!admin) {
    throw new Error('[seed] No hay User ADMIN y no se pudo crear')
  }

  // Demos solo en local. En prod: no crear con Doctor123!/Asistente123!.
  const doctor = await ensureUser({
    email: 'doctor@consultorio.local',
    name: 'Dr. Fernando Texeira Núñez',
    role: Role.DOCTOR,
    password: process.env.SEED_DOCTOR_PASSWORD ?? 'Doctor123!',
    specialty: 'Odontólogo · Ortodoncista · Implantólogo',
    licenseId: '—',
    phone: '47334971',
    allowCreateInProduction: Boolean(process.env.SEED_DOCTOR_PASSWORD),
  })

  await ensureUser({
    email: 'asistente@consultorio.local',
    name: 'Asistente',
    role: Role.ASSISTANT,
    password: process.env.SEED_ASSISTANT_PASSWORD ?? 'Asistente123!',
    allowCreateInProduction: Boolean(process.env.SEED_ASSISTANT_PASSWORD),
  })

  for (const cat of APPOINTMENT_CATEGORIES) {
    await prisma.appointmentCategory.upsert({
      where: { name: cat.name },
      update: { color: cat.color, isActive: true },
      create: cat,
    })
  }

  for (const name of PROCEDURES) {
    const existing = await prisma.procedure.findFirst({ where: { name } })
    if (!existing) {
      await prisma.procedure.create({
        data: { name, price: 0, isActive: true },
      })
    }
  }

  for (const name of EXPENSE_CATEGORIES) {
    await prisma.expenseCategory.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, isActive: true },
    })
  }

  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      clinicName: 'Consultorio Odontológico Dr. Fernando Texeira Núñez',
      headline: 'Odontología · Ortodoncia · Implantes',
      address: 'Uruguay 1580 — Barrio Centro, Salto',
      phone: '4733 4971',
      email: 'fertex@adinet.com.uy',
      currencySymbol: '$',
      workDays: [1, 2, 3, 4, 5],
      workStartTime: '10:00',
      workEndTime: '19:00',
      defaultSlotMinutes: 30,
    },
  })

  // Web pública / chat (ex server/)
  const siteAdminEmail = siteEnv.adminEmail.toLowerCase()
  const siteAdminPassword = siteEnv.adminPassword
  const existingSiteAdmin = await prisma.siteAdmin.findUnique({ where: { email: siteAdminEmail } })
  if (!existingSiteAdmin) {
    if (isProductionRuntime() && isInsecureSecret(siteAdminPassword)) {
      throw new Error('[seed] No se crea SiteAdmin con password inseguro en producción')
    }
    await prisma.siteAdmin.create({
      data: {
        email: siteAdminEmail,
        passwordHash: await bcrypt.hash(siteAdminPassword, 10),
      },
    })
  } else if (process.env.ADMIN_PASSWORD && !isInsecureSecret(siteAdminPassword)) {
    const matches = await bcrypt.compare(siteAdminPassword, existingSiteAdmin.passwordHash)
    if (!matches) {
      await prisma.siteAdmin.update({
        where: { id: existingSiteAdmin.id },
        data: { passwordHash: await bcrypt.hash(siteAdminPassword, 10) },
      })
      console.log(`[seed] SiteAdmin password synced from ADMIN_PASSWORD`)
    }
  }

  for (const asset of DEFAULT_ASSETS) {
    await prisma.siteAsset.upsert({
      where: { key: asset.key },
      create: asset,
      update: { label: asset.label, sortOrder: asset.sortOrder },
    })
  }

  for (const item of DEFAULT_KNOWLEDGE) {
    const found = await prisma.knowledgeChunk.findUnique({ where: { slug: item.slug } })
    if (found) continue
    await prisma.knowledgeChunk.create({
      data: {
        slug: item.slug,
        topic: item.topic,
        keywords: [...item.keywords],
        context: item.context,
        channel: item.channel,
        sortOrder: item.sortOrder,
        active: true,
      },
    })
  }

  console.log('Seed OK')
  if (!isProductionRuntime()) {
    console.log(`  Admin sistema:    admin@consultorio.local / (SEED_ADMIN_PASSWORD o default local)`)
    console.log(`  Admin web /admin: ${siteAdminEmail} / (ADMIN_PASSWORD o default local)`)
    console.log('  Doctor:   doctor@consultorio.local / Doctor123! (solo local)')
    console.log('  Asistente: asistente@consultorio.local / Asistente123! (solo local)')
  } else {
    console.log(`  Admin sistema: admin@consultorio.local (password desde SEED_ADMIN_PASSWORD)`)
    console.log(`  Admin web /admin: ${siteAdminEmail} (password desde ADMIN_PASSWORD)`)
    if (!doctor) console.log('  Doctor/Asistente demo: no creados en producción')
  }
  console.log(`  IDs: admin=${admin.id}${doctor ? ` doctor=${doctor.id}` : ''}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
