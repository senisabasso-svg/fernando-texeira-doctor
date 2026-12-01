import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { PaymentForm } from '@/components/payment-form'
import { getActiveDoctors } from '@/lib/patient-queries'
import { getSettings } from '@/lib/settings'
import { prisma } from '@/lib/prisma'

export default async function NuevoPagoPage({
  searchParams,
}: {
  searchParams: Promise<{ paciente?: string }>
}) {
  await requirePathAccess('/pagos/nuevo')
  const params = await searchParams
  const [doctors, settings, patient] = await Promise.all([
    getActiveDoctors(),
    getSettings(),
    params.paciente
      ? prisma.patient.findFirst({
          where: { id: Number(params.paciente), deletedAt: null },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            documentId: true,
            phone: true,
            doctorId: true,
          },
        })
      : Promise.resolve(null),
  ])

  return (
    <div>
      <PageHeader
        title="Nuevo cobro"
        description="Constructor por líneas. Los totales se recalculan en el servidor al guardar."
      />
      <PaymentForm
        doctors={doctors}
        defaultDiscountType={settings.defaultDiscountType}
        initialPatient={patient}
      />
    </div>
  )
}
