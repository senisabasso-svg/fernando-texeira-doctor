import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { PatientForm } from '@/components/patient-form'
import { getActiveDoctors } from '@/lib/patient-queries'

export default async function NuevoPacientePage() {
  await requirePathAccess('/pacientes/nuevo')
  const doctors = await getActiveDoctors()

  return (
    <div>
      <PageHeader
        title="Nuevo paciente"
        description="Completá identificación, contacto y datos de consulta."
      />
      <PatientForm mode="create" doctors={doctors} />
    </div>
  )
}
