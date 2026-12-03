'use client'

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export function PatientSearchBox({ initialQ = '' }: { initialQ?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [q, setQ] = useState(initialQ)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    setQ(initialQ)
  }, [initialQ])

  useEffect(() => {
    const handle = setTimeout(() => {
      const current = searchParams.get('q') ?? ''
      if (q === current) return
      const params = new URLSearchParams(searchParams.toString())
      if (q.trim()) params.set('q', q.trim())
      else params.delete('q')
      params.delete('page')
      startTransition(() => {
        router.replace(`${pathname}?${params.toString()}`)
      })
    }, 320)
    return () => clearTimeout(handle)
  }, [q, pathname, router, searchParams])

  return (
    <div className="relative w-full max-w-xl flex-1">
      <label htmlFor="patient-list-search" className="sr-only">
        Buscar pacientes
      </label>
      <input
        id="patient-list-search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Nombre, cédula, teléfono o historia…"
        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200 sm:py-2"
      />
      {pending && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
          …
        </span>
      )}
    </div>
  )
}
