import Link from 'next/link'
import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { listPatientDuplicateGroupsAction } from '@/app/actions/patient-duplicates'
import { patientFullName } from '@/lib/patients'

export default async function PacientesDuplicadosPage() {
  await requireRole('ADMIN')
  const groups = await listPatientDuplicateGroupsAction()

  return (
    <div>
      <PageHeader
        title="Posibles duplicados"
        description="Grupos por teléfono normalizado o mismo apellido + nombre. Revisá antes de fusionar a mano."
        actions={
          <Link
            href="/configuracion"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Volver a configuración
          </Link>
        }
      />

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600 shadow-sm">
          No se detectaron grupos sospechosos en la muestra actual.
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{groups.length} grupo(s) candidatos</p>
          {groups.map((g) => (
            <section
              key={g.key}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {g.reason === 'phone' ? 'Mismo teléfono' : 'Mismo nombre'} · {g.key}
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Historia</th>
                      <th className="px-4 py-2">Paciente</th>
                      <th className="px-4 py-2">Cédula</th>
                      <th className="px-4 py-2">Teléfono</th>
                      <th className="px-4 py-2">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.patients.map((p) => (
                      <tr key={p.id} className="border-t border-slate-100">
                        <td className="px-4 py-2 font-mono text-xs">#{p.id}</td>
                        <td className="px-4 py-2">{patientFullName(p)}</td>
                        <td className="px-4 py-2">{p.documentId || '—'}</td>
                        <td className="px-4 py-2">{p.phone || '—'}</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-2">
                            <Link href={`/pacientes/${p.id}`} className="text-teal-700 hover:underline">
                              Ver
                            </Link>
                            <Link
                              href={`/pacientes/${p.id}/editar`}
                              className="text-slate-700 hover:underline"
                            >
                              Editar
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
