import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { SettingsForm } from '@/components/settings-form'
import { getSettings } from '@/lib/settings'

export default async function ConfiguracionPage() {
  await requireRole('ADMIN')
  const settings = await getSettings()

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
    </div>
  )
}
