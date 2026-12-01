import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { DEFAULT_ASSETS } from '../src/lib/default-assets'
import { DEFAULT_KNOWLEDGE } from '../src/clinic/defaultKnowledge'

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

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!'
  const passwordHash = await bcrypt.hash(adminPassword, 12)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@consultorio.local' },
    update: {},
    create: {
      email: 'admin@consultorio.local',
      passwordHash,
      name: 'Administrador',
      role: Role.ADMIN,
      isActive: true,
    },
  })

  const doctorPassword = await bcrypt.hash('Doctor123!', 12)
  const doctor = await prisma.user.upsert({
    where: { email: 'doctor@consultorio.local' },
    update: {},
    create: {
      email: 'doctor@consultorio.local',
      passwordHash: doctorPassword,
      name: 'Dr. Fernando Texeira Núñez',
      role: Role.DOCTOR,
      specialty: 'Odontólogo · Ortodoncista · Implantólogo',
      licenseId: '—',
      phone: '47334971',
      isActive: true,
    },
  })

  await prisma.user.upsert({
    where: { email: 'asistente@consultorio.local' },
    update: {},
    create: {
      email: 'asistente@consultorio.local',
      passwordHash: await bcrypt.hash('Asistente123!', 12),
      name: 'Asistente',
      role: Role.ASSISTANT,
      isActive: true,
    },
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
  const siteAdminEmail = (process.env.ADMIN_EMAIL ?? 'admin@consultorio.local').toLowerCase()
  const siteAdminPassword = process.env.ADMIN_PASSWORD ?? adminPassword
  await prisma.siteAdmin.upsert({
    where: { email: siteAdminEmail },
    update: {},
    create: {
      email: siteAdminEmail,
      passwordHash: await bcrypt.hash(siteAdminPassword, 10),
    },
  })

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
  console.log(`  Admin sistema:    admin@consultorio.local / ${adminPassword}`)
  console.log(`  Admin web /admin: ${siteAdminEmail} / ${siteAdminPassword}`)
  console.log('  Doctor:   doctor@consultorio.local / Doctor123!')
  console.log('  Asistente: asistente@consultorio.local / Asistente123!')
  console.log(`  IDs: admin=${admin.id} doctor=${doctor.id}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
