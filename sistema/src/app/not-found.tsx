import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-6 text-center text-slate-900">
      <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">Consultorio</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Página no encontrada</h1>
      <p className="mt-3 max-w-md text-sm text-slate-600">
        Esa ruta no existe o el registro ya no está disponible. Volvé al inicio o a la lista de
        pacientes.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Ir al inicio
        </Link>
        <Link
          href="/pacientes"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Ver pacientes
        </Link>
      </div>
    </main>
  )
}
