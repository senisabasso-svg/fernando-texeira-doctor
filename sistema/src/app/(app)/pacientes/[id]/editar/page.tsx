import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { PatientForm } from '@/components/patient-form'
import { getActiveDoctors, getPatientOr404 } from '@/lib/patient-queries'
import { patientFullName } from '@/lib/patients'

export default async function EditarPacientePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}`)
  const [{ patient }, doctors] = await Promise.all([getPatientOr404(id), getActiveDoctors()])

  return (
    <div>
      <PageHeader
        title={`Editar · ${patientFullName(patient)}`}
        description={`Historia #${patient.id}`}
      />
      <PatientForm
        mode="edit"
        doctors={doctors}
        initial={{
          id: patient.id,
          firstName: patient.firstName,
          lastName: patient.lastName,
          documentId: patient.documentId,
          birthDate: patient.birthDate,
          phone: patient.phone,
          phoneLandline: patient.phoneLandline,
          email: patient.email,
          address: patient.address,
          doctorId: patient.doctorId,
          occupation: patient.occupation,
          consultReason: patient.consultReason,
          referralSource: patient.referralSource,
          notes: patient.notes,
          imageUrl: patient.imageUrl,
        }}
      />
    </div>
  )
}
