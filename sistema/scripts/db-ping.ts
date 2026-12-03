import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const host = (process.env.DATABASE_URL || '').replace(/:[^:@/]+@/, ':****@')
  console.log('connecting', host)
  const users = await prisma.user.count()
  const patients = await prisma.patient.count()
  console.log({ users, patients })
}

main()
  .catch((e) => {
    console.error('FAIL', e instanceof Error ? e.message : e)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
