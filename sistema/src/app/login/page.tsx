import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { LoginForm } from './login-form'

export default async function LoginPage() {
  const session = await auth()
  if (session?.user) redirect('/')

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
          Login sistema
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Gestión del consultorio
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Ingresá con tu usuario del sistema (distinto del admin de la web pública).
        </p>
        <div className="mt-6">
          <Suspense fallback={<p className="text-sm text-slate-500">Cargando…</p>}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  )
}
