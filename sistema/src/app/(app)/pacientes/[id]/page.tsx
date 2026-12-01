import Link from 'next/link'
import { requirePathAccess } from '@/lib/auth-guards'
import { PatientProfileHeader } from '@/components/patient-profile-header'
import { getPatientOr404 } from '@/lib/patient-queries'
import { calcAge, formatDate } from '@/lib/dates'

export default async function PacienteFichaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}`)
  const { patient, balance } = await getPatientOr404(id)
  const age = calcAge(patient.birthDate)

  const fields: Array<{ label: string; value: string }> = [
    { label: 'Nombre', value: patient.firstName },
    { label: 'Apellido', value: patient.lastName },
    { label: 'Cédula', value: patient.documentId ?? '—' },
    {
      label: 'Fecha de nacimiento',
      value: patient.birthDate
        ? `${formatDate(patient.birthDate)}${age != null ? ` (${age} años)` : ''}`
        : '—',
    },
    { label: 'Celular', value: patient.phone ?? '—' },
    { label: 'Teléfono fijo', value: patient.phoneLandline ?? '—' },
    { label: 'Email', value: patient.email ?? '—' },
    { label: 'Domicilio', value: patient.address ?? '—' },
    { label: 'Doctor asignado', value: patient.doctor.name },
    { label: 'Ocupación', value: patient.occupation ?? '—' },
    { label: 'Motivo de consulta', value: patient.consultReason ?? '—' },
    { label: 'Cómo llegó', value: patient.referralSource ?? '—' },
    { label: 'Notas', value: patient.notes ?? '—' },
  ]

  return (
    <div>
      <PatientProfileHeader patient={patient} balance={balance} activeTab="datos" />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Datos del paciente</h2>
          <Link
            href={`/pacientes/${patient.id}/editar`}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
          >
            Editar
          </Link>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.label} className={f.label === 'Notas' || f.label === 'Motivo de consulta' ? 'sm:col-span-2' : ''}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {f.label}
              </dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-900">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
