import Link from 'next/link'
import type { AppointmentStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requirePathAccess } from '@/lib/auth-guards'
import { PatientProfileHeader } from '@/components/patient-profile-header'
import { StatusBadge } from '@/components/status-badge'
import { EmptyState } from '@/components/empty-state'
import { getPatientOr404 } from '@/lib/patient-queries'
import { formatDateTime } from '@/lib/dates'
import { APPOINTMENT_STATUS_LABELS } from '@/lib/appointments'

const PAGE_SIZE = 25

export default async function PacienteTurnosPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ estado?: string; page?: string }>
}) {
  const { id: raw } = await params
  const id = Number(raw)
  await requirePathAccess(`/pacientes/${id}`)
  const sp = await searchParams
  const { patient, balance } = await getPatientOr404(id)

  const statusFilter =
    sp.estado && sp.estado in APPOINTMENT_STATUS_LABELS
      ? (sp.estado as AppointmentStatus)
      : undefined
  const page = Math.max(1, Number(sp.page) || 1)

  const where = {
    patientId: id,
    deletedAt: null,
    ...(statusFilter ? { status: statusFilter } : {}),
  }

  const [total, appointments] = await Promise.all([
    prisma.appointment.count({ where }),
    prisma.appointment.findMany({
      where,
      include: {
        category: { select: { name: true, color: true } },
        doctor: { select: { name: true } },
      },
      orderBy: { startsAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div>
      <PatientProfileHeader patient={patient} balance={balance} activeTab="turnos" />

      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip href={`/pacientes/${id}/turnos`} active={!statusFilter} label="Todos" />
        {(Object.keys(APPOINTMENT_STATUS_LABELS) as AppointmentStatus[]).map((status) => (
          <FilterChip
            key={status}
            href={`/pacientes/${id}/turnos?estado=${status}`}
            active={statusFilter === status}
            label={APPOINTMENT_STATUS_LABELS[status]}
          />
        ))}
      </div>

      {appointments.length === 0 ? (
        <EmptyState
          title="Sin turnos"
          description="Este paciente todavía no tiene turnos registrados con el filtro actual."
          action={
            <Link
              href={`/agenda?nuevo=1&paciente=${id}`}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Agendar turno
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Fecha y hora</th>
                  <th className="px-4 py-3 font-semibold">Doctor</th>
                  <th className="px-4 py-3 font-semibold">Categoría</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 font-semibold">Notas</th>
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatDateTime(a.startsAt)}
                      <div className="text-xs font-normal text-slate-500">
                        hasta {formatDateTime(a.endsAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{a.doctor.name}</td>
                    <td className="px-4 py-3">
                      {a.category ? (
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: a.category.color }}
                          />
                          {a.category.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                      {a.notes ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex justify-between text-sm">
          <p className="text-slate-600">
            Página {page} de {totalPages} · {total} turnos
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/pacientes/${id}/turnos?${statusFilter ? `estado=${statusFilter}&` : ''}page=${page - 1}`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                Anterior
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`/pacientes/${id}/turnos?${statusFilter ? `estado=${statusFilter}&` : ''}page=${page + 1}`}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                Siguiente
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function FilterChip({
  href,
  label,
  active,
}: {
  href: string
  label: string
  active: boolean
}) {
  return (
    <Link
      href={href}
      className={
        active
          ? 'rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white'
          : 'rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50'
      }
    >
      {label}
    </Link>
  )
}
