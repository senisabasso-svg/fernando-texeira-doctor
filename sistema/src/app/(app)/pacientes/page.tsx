import Link from 'next/link'
import { Suspense } from 'react'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requirePathAccess } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import { MoneyDisplay } from '@/components/money-display'
import { PatientSearchBox } from '@/components/patient-search-box'
import { formatDate } from '@/lib/dates'
import {
  PATIENT_PAGE_SIZE,
  buildPatientSearchWhere,
  getLastAppointmentDates,
  getPatientBalances,
  getPatientIdsWithDebt,
  patientFullName,
  type PatientSort,
} from '@/lib/patients'
import { getActiveDoctors } from '@/lib/patient-queries'
import { digitsOnly } from '@/lib/phone'

type Search = {
  q?: string
  doctorId?: string
  deuda?: string
  page?: string
  sort?: string
  dir?: string
}

export default async function PacientesPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  await requirePathAccess('/pacientes')
  const params = await searchParams
  const q = params.q?.trim() ?? ''
  const doctorId = params.doctorId?.trim() || undefined
  const withDebt = params.deuda === '1'
  const page = Math.max(1, Number(params.page) || 1)
  const sort = (params.sort as PatientSort) || 'nombre'
  const dir = params.dir === 'desc' ? 'desc' : 'asc'

  const doctors = await getActiveDoctors()
  const searchWhere = buildPatientSearchWhere(q)
  const debtIds = withDebt ? await getPatientIdsWithDebt() : null

  const where: Prisma.PatientWhereInput = {
    deletedAt: null,
    ...(searchWhere ?? {}),
    ...(doctorId ? { doctorId } : {}),
    ...(withDebt
      ? debtIds && debtIds.length > 0
        ? { id: { in: debtIds } }
        : { id: { in: [-1] } }
      : {}),
  }

  const total = await prisma.patient.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / PATIENT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)

  // Saldo y último turno se resuelven aparte; el orden por esas columnas
  // se aplica en memoria solo sobre la página actual cuando no son sort keys globales.
  let patients = await prisma.patient.findMany({
    where,
    include: {
      doctor: { select: { id: true, name: true } },
    },
    orderBy: orderByFor(sort, dir),
    skip: (safePage - 1) * PATIENT_PAGE_SIZE,
    take: PATIENT_PAGE_SIZE,
  })

  let balances = await getPatientBalances(patients.map((p) => p.id))
  let lastAppointments = await getLastAppointmentDates(patients.map((p) => p.id))

  if (sort === 'saldo' || sort === 'ultimoTurno' || sort === 'cedula' || sort === 'nombre') {
    // Orden global en memoria + página (CI numérica / nombre case-insensitive).
    const allRows = await prisma.patient.findMany({
      where,
      select: { id: true, documentId: true, firstName: true, lastName: true },
    })
    const allIds = allRows.map((p) => p.id)

    if (sort === 'saldo' || sort === 'ultimoTurno') {
      balances = await getPatientBalances(allIds)
      lastAppointments = await getLastAppointmentDates(allIds)
    }

    const sortedIds = [...allRows]
      .sort((a, b) => {
        if (sort === 'saldo') {
          const av = balances.get(a.id) ?? 0
          const bv = balances.get(b.id) ?? 0
          return dir === 'asc' ? av - bv : bv - av
        }
        if (sort === 'ultimoTurno') {
          const ad = lastAppointments.get(a.id)?.getTime() ?? 0
          const bd = lastAppointments.get(b.id)?.getTime() ?? 0
          return dir === 'asc' ? ad - bd : bd - ad
        }
        if (sort === 'nombre') {
          const cmp = a.lastName.localeCompare(b.lastName, 'es', { sensitivity: 'base' })
          if (cmp !== 0) return dir === 'asc' ? cmp : -cmp
          const cmp2 = a.firstName.localeCompare(b.firstName, 'es', { sensitivity: 'base' })
          return dir === 'asc' ? cmp2 : -cmp2
        }
        const av = digitsOnly(a.documentId || '').padStart(8, '0')
        const bv = digitsOnly(b.documentId || '').padStart(8, '0')
        const emptyA = !a.documentId
        const emptyB = !b.documentId
        if (emptyA !== emptyB) return emptyA ? 1 : -1
        return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
      })
      .map((p) => p.id)

    const pageIds = sortedIds.slice(
      (safePage - 1) * PATIENT_PAGE_SIZE,
      safePage * PATIENT_PAGE_SIZE,
    )

    if (sort === 'saldo' || sort === 'ultimoTurno') {
      balances = await getPatientBalances(pageIds)
      lastAppointments = await getLastAppointmentDates(pageIds)
    } else {
      balances = await getPatientBalances(pageIds)
      lastAppointments = await getLastAppointmentDates(pageIds)
    }

    const map = new Map(
      (
        await prisma.patient.findMany({
          where: { id: { in: pageIds } },
          include: { doctor: { select: { id: true, name: true } } },
        })
      ).map((p) => [p.id, p]),
    )
    patients = pageIds.map((id) => map.get(id)!).filter(Boolean)
  }

  function hrefFor(overrides: Partial<Search & { page: string }>) {
    const next = new URLSearchParams()
    const merged = {
      q: q || undefined,
      doctorId,
      deuda: withDebt ? '1' : undefined,
      page: String(safePage),
      sort,
      dir,
      ...overrides,
    }
    Object.entries(merged).forEach(([k, v]) => {
      if (v) next.set(k, v)
    })
    return `/pacientes?${next.toString()}`
  }

  function sortHref(column: PatientSort) {
    const nextDir = sort === column && dir === 'asc' ? 'desc' : 'asc'
    return hrefFor({ sort: column, dir: nextDir, page: '1' })
  }

  return (
    <div>
      <PageHeader
        title="Pacientes"
        description="Buscá por nombre, cédula, teléfono o número de historia."
        actions={
          <Link
            href="/pacientes/nuevo"
            className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 sm:w-auto sm:py-2"
          >
            Nuevo paciente
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Suspense fallback={<div className="h-10 max-w-xl flex-1 animate-pulse rounded-lg bg-slate-200" />}>
          <PatientSearchBox initialQ={q} />
        </Suspense>

        <form method="get" action="/pacientes" className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {q && <input type="hidden" name="q" value={q} />}
          {sort !== 'nombre' && <input type="hidden" name="sort" value={sort} />}
          {dir !== 'asc' && <input type="hidden" name="dir" value={dir} />}
          <label htmlFor="doctorId" className="sr-only">
            Doctor
          </label>
          <select
            id="doctorId"
            name="doctorId"
            defaultValue={doctorId ?? ''}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-auto sm:py-2"
          >
            <option value="">Todos los doctores</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm sm:py-2">
            <input type="checkbox" name="deuda" value="1" defaultChecked={withDebt} />
            Solo con deuda
          </label>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium hover:bg-slate-50 sm:py-2"
          >
            Filtrar
          </button>
        </form>
      </div>

      <p className="mb-3 text-sm text-slate-600">
        {total} paciente{total === 1 ? '' : 's'}
        {withDebt ? ' con saldo pendiente' : ''}
      </p>

      {patients.length === 0 ? (
        <EmptyState
          title="No hay pacientes"
          description={
            q || doctorId || withDebt
              ? 'No encontramos resultados con esos filtros. Probá ampliar la búsqueda.'
              : 'Cargá el primer paciente para empezar a agendar turnos y cobrar.'
          }
          action={
            <Link
              href="/pacientes/nuevo"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Nuevo paciente
            </Link>
          }
        />
      ) : (
        <>
          {/* Mobile: tarjetas legibles a ancho completo */}
          <ul className="space-y-3 md:hidden">
            {patients.map((p) => {
              const balance = balances.get(p.id) ?? 0
              const last = lastAppointments.get(p.id)
              return (
                <li
                  key={p.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Historia #{p.id}
                      </p>
                      <Link
                        href={`/pacientes/${p.id}`}
                        className="mt-0.5 block truncate text-base font-semibold text-teal-900"
                      >
                        {patientFullName(p)}
                      </Link>
                      <p className="mt-1 text-sm text-slate-600">
                        {p.documentId ?? 'Sin cédula'}
                        {p.phone ? ` · ${p.phone}` : ''}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-500">Dr/a. {p.doctor.name}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                        Saldo
                      </p>
                      <MoneyDisplay value={balance} emphasize />
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Última visita: {formatDate(last)}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-medium">
                    <Link
                      href={`/pacientes/${p.id}`}
                      className="rounded-lg bg-teal-50 px-3 py-2 text-center text-teal-800"
                    >
                      Ver
                    </Link>
                    <Link
                      href={`/pacientes/${p.id}/editar`}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-center text-slate-700"
                    >
                      Editar
                    </Link>
                    <Link
                      href={`/agenda?nuevo=1&paciente=${p.id}`}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-center text-slate-700"
                    >
                      Agendar
                    </Link>
                    <Link
                      href={`/pagos/nuevo?paciente=${p.id}`}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-center text-slate-700"
                    >
                      Cobrar
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Desktop: tabla */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <SortTh href={sortHref('historia')} label="N° Historia" active={sort === 'historia'} dir={dir} />
                    <SortTh href={sortHref('nombre')} label="Apellido y nombre" active={sort === 'nombre'} dir={dir} />
                    <SortTh href={sortHref('cedula')} label="Cédula" active={sort === 'cedula'} dir={dir} />
                    <th className="px-4 py-3 font-semibold">Teléfono</th>
                    <SortTh href={sortHref('doctor')} label="Doctor" active={sort === 'doctor'} dir={dir} />
                    <SortTh href={sortHref('saldo')} label="Saldo" active={sort === 'saldo'} dir={dir} />
                    <SortTh href={sortHref('ultimoTurno')} label="Última visita" active={sort === 'ultimoTurno'} dir={dir} />
                    <th className="px-4 py-3 font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((p) => {
                    const balance = balances.get(p.id) ?? 0
                    const last = lastAppointments.get(p.id)
                    return (
                      <tr key={p.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-medium text-slate-900">{p.id}</td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/pacientes/${p.id}`}
                            className="font-medium text-teal-800 hover:underline"
                          >
                            {patientFullName(p)}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.documentId ?? '—'}</td>
                        <td className="px-4 py-3 text-slate-700">{p.phone ?? '—'}</td>
                        <td className="px-4 py-3 text-slate-700">{p.doctor.name}</td>
                        <td className="px-4 py-3">
                          <MoneyDisplay value={balance} emphasize />
                        </td>
                        <td className="px-4 py-3 text-slate-700">{formatDate(last)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2 text-xs font-medium">
                            <Link href={`/pacientes/${p.id}`} className="text-teal-700 hover:underline">
                              Ver
                            </Link>
                            <Link
                              href={`/pacientes/${p.id}/editar`}
                              className="text-slate-700 hover:underline"
                            >
                              Editar
                            </Link>
                            <Link
                              href={`/agenda?nuevo=1&paciente=${p.id}`}
                              className="text-slate-700 hover:underline"
                            >
                              Agendar
                            </Link>
                            <Link
                              href={`/pagos/nuevo?paciente=${p.id}`}
                              className="text-slate-700 hover:underline"
                            >
                              Cobrar
                            </Link>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-slate-600">
            Página {safePage} de {totalPages}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {safePage > 1 ? (
              <Link
                href={hrefFor({ page: String(safePage - 1) })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-medium hover:bg-slate-50 sm:py-1.5"
              >
                Anterior
              </Link>
            ) : (
              <span className="rounded-lg border border-transparent px-3 py-2.5 sm:hidden" />
            )}
            {safePage < totalPages && (
              <Link
                href={hrefFor({ page: String(safePage + 1) })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-medium hover:bg-slate-50 sm:py-1.5"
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

function orderByFor(
  sort: PatientSort,
  dir: 'asc' | 'desc',
): Prisma.PatientOrderByWithRelationInput | Prisma.PatientOrderByWithRelationInput[] {
  switch (sort) {
    case 'historia':
      return { id: dir }
    case 'cedula':
      return { documentId: dir }
    case 'telefono':
      return { phone: dir }
    case 'doctor':
      return { doctor: { name: dir } }
    case 'saldo':
    case 'ultimoTurno':
      return [{ lastName: 'asc' }, { firstName: 'asc' }]
    case 'nombre':
    default:
      return [{ lastName: dir }, { firstName: dir }]
  }
}

function SortTh({
  href,
  label,
  active,
  dir,
}: {
  href: string
  label: string
  active: boolean
  dir: 'asc' | 'desc'
}) {
  return (
    <th className="px-4 py-3 font-semibold">
      <Link href={href} className="inline-flex items-center gap-1 hover:text-slate-800">
        {label}
        {active && <span aria-hidden>{dir === 'asc' ? '↑' : '↓'}</span>}
      </Link>
    </th>
  )
}
