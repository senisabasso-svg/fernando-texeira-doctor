import { auth, signOut } from '@/lib/auth'

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrador',
  DOCTOR: 'Doctor',
  ASSISTANT: 'Asistente',
  ACCOUNTANT: 'Contador',
  LAB: 'Laboratorio',
}

export default async function HomePage() {
  const session = await auth()
  const user = session?.user

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              Sistema de gestión
            </p>
            <h1 className="text-lg font-semibold text-slate-900">
              Consultorio · Fase 1 lista
            </h1>
          </div>
          <form
            action={async () => {
              'use server'
              await signOut({ redirectTo: '/login' })
            }}
          >
            <button
              type="submit"
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Salir
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-900">Sesión activa</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Nombre</dt>
              <dd className="font-medium text-slate-900">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium text-slate-900">{user?.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Rol</dt>
              <dd className="font-medium text-slate-900">
                {user?.role ? ROLE_LABEL[user.role] ?? user.role : '—'}
              </dd>
            </div>
          </dl>
          <p className="mt-6 text-sm leading-relaxed text-slate-600">
            Fase 1 completada: proyecto Next.js, schema Prisma, seed y login del sistema
            (Auth.js). Próxima fase: layout con sidebar, guardas por rol y ABM de usuarios.
          </p>
        </div>
      </div>
    </main>
  )
}
