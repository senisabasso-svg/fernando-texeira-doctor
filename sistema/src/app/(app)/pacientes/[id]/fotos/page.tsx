import Link from 'next/link'
import { requirePathAccess } from '@/lib/auth-guards'
import { PatientProfileHeader } from '@/components/patient-profile-header'
import { EmptyState } from '@/components/empty-state'
import { getPatientOr404 } from '@/lib/patient-queries'
import { listPatientMedia } from '@/lib/patient-media'
import { formatDateTime } from '@/lib/dates'

export default async function PacienteFotosPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}`)
  const { patient, balance } = await getPatientOr404(id)
  const media = await listPatientMedia(id)

  return (
    <div>
      <PatientProfileHeader patient={patient} balance={balance} activeTab="fotos" />

      {media.length === 0 ? (
        <EmptyState
          title="Sin fotos"
          description="Cuando el paciente mande imágenes por WhatsApp, van a quedar acá (y asociadas al turno próximo si ya tiene uno)."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((m) => (
            <article
              key={m.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <a href={`/api/patient-media/${m.id}`} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/patient-media/${m.id}`}
                  alt={m.caption || 'Foto del paciente'}
                  className="aspect-[4/3] w-full object-cover bg-slate-100"
                />
              </a>
              <div className="space-y-1 p-3 text-sm">
                <p className="text-xs text-slate-500">{formatDateTime(m.createdAt)}</p>
                <p className="font-medium text-slate-800">
                  {m.source === 'whatsapp' ? 'WhatsApp' : m.source}
                  {m.appointmentId ? (
                    <>
                      {' '}
                      ·{' '}
                      <Link href="/agenda" className="text-teal-700 hover:underline">
                        turno #{m.appointmentId}
                      </Link>
                    </>
                  ) : (
                    <span className="text-slate-500"> · sin turno vinculado</span>
                  )}
                </p>
                {m.caption && <p className="text-slate-600">{m.caption}</p>}
                <p className="text-xs text-slate-400">
                  {(m.byteSize / 1024).toFixed(0)} KB · {m.mimeType}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
