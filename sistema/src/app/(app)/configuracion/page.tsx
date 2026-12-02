import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { SettingsForm } from '@/components/settings-form'
import { PatientBulkImport } from '@/components/patient-bulk-import'
import { getSettings } from '@/lib/settings'
import { prisma } from '@/lib/prisma'

export default async function ConfiguracionPage() {
  await requireRole('ADMIN')
  const [settings, doctors] = await Promise.all([
    getSettings(),
    prisma.user.findMany({
      where: { role: 'DOCTOR', isActive: true, deletedAt: null },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ])

  return (
    <div>
      <PageHeader
        title="Configuración"
        description="Datos del consultorio, moneda, días y horario de atención."
      />
      <SettingsForm
        initial={{
          clinicName: settings.clinicName,
          headline: settings.headline,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          currencySymbol: settings.currencySymbol,
          defaultDiscountType: settings.defaultDiscountType,
          workDays: settings.workDays,
          workStartTime: settings.workStartTime,
          workEndTime: settings.workEndTime,
          defaultSlotMinutes: settings.defaultSlotMinutes,
        }}
      />
      <PatientBulkImport doctors={doctors} />
    </div>
  )
}
