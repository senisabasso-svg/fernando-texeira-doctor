'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/agente/contexto', label: 'Contexto' },
  { href: '/agente/historial', label: 'Historial' },
  { href: '/agente/parametros', label: 'Parámetros' },
] as const

export function AgentSectionNav() {
  const pathname = usePathname()
  return (
    <nav className="mb-6 flex flex-wrap gap-2" aria-label="Sección Agente">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
              active
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
