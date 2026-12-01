import { notFound } from 'next/navigation'
import { prisma } from './prisma'
import { getPatientBalances } from './patients'

export async function getActiveDoctors() {
  return prisma.user.findMany({
    where: { role: 'DOCTOR', isActive: true, deletedAt: null },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

export async function getPatientOr404(id: number) {
  const patient = await prisma.patient.findFirst({
    where: { id, deletedAt: null },
    include: {
      doctor: { select: { id: true, name: true } },
    },
  })
  if (!patient) notFound()
  const balances = await getPatientBalances([patient.id])
  return {
    patient,
    balance: balances.get(patient.id) ?? 0,
  }
}
