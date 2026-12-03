import { requirePathAccess } from '@/lib/auth-guards'
import { PatientProfileHeader } from '@/components/patient-profile-header'
import { ClinicalNotesPanel } from '@/components/clinical-notes-panel'
import { getPatientOr404 } from '@/lib/patient-queries'
import { listClinicalNotes } from '@/app/actions/clinical-notes'

export default async function PacienteHistoriaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}/historia`)
  const { patient, balance } = await getPatientOr404(id)
  const notes = await listClinicalNotes(id)

  return (
    <div>
      <PatientProfileHeader patient={patient} balance={balance} activeTab="historia" />
      <ClinicalNotesPanel
        patientId={id}
        notes={notes.map((n) => ({
          id: n.id,
          notedAt: n.notedAt.toISOString(),
          description: n.description,
          imageUrl: n.imageUrl,
          createdByName: n.createdBy?.name ?? null,
        }))}
      />
    </div>
  )
}
