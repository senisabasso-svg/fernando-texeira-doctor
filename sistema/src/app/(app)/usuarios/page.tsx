import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth-guards'
import { ROLE_LABELS } from '@/lib/roles'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/empty-state'
import type { Role } from '@prisma/client'

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>
}) {
  await requireRole('ADMIN')
  const params = await searchParams
  const roleFilter =
    params.role && Object.keys(ROLE_LABELS).includes(params.role)
      ? (params.role as Role)
      : undefined

  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      ...(roleFilter ? { role: roleFilter } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      phone: true,
      isActive: true,
      specialty: true,
      updatedAt: true,
    },
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    take: 100,
  })

  return (
    <div>
      <PageHeader
        title="Usuarios"
        description="Alta y administración de cuentas del sistema."
        actions={
          <Link
            href="/usuarios/nuevo"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Nuevo usuario
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip href="/usuarios" active={!roleFilter} label="Todos" />
        {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
          <FilterChip
            key={role}
            href={`/usuarios?role=${role}`}
            active={roleFilter === role}
            label={ROLE_LABELS[role]}
          />
        ))}
      </div>

      {users.length === 0 ? (
        <EmptyState
          title="No hay usuarios"
          description="Creá el primero para que el equipo pueda ingresar al sistema."
          action={
            <Link
              href="/usuarios/nuevo"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Nuevo usuario
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nombre</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Rol</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                  <th className="px-4 py-3 font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{u.name}</div>
                      {u.specialty && <div className="text-xs text-slate-500">{u.specialty}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{u.email}</td>
                    <td className="px-4 py-3 text-slate-700">{ROLE_LABELS[u.role]}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          u.isActive
                            ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700'
                            : 'rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600'
                        }
                      >
                        {u.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/usuarios/${u.id}`}
                        className="font-medium text-teal-700 hover:underline"
                      >
                        Editar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
