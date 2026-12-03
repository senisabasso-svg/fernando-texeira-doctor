'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { signOut } from 'next-auth/react'
import clsx from 'clsx'
import { ChevronDown, Menu, Search, UserRound } from 'lucide-react'
import type { Role } from '@prisma/client'
import { filterNavForRole } from '@/lib/nav'
import { ROLE_LABELS } from '@/lib/roles'
import { AdminAssistantFab } from '@/components/admin-assistant-fab'

type Props = {
  user: { name: string; email: string; role: Role }
  children: React.ReactNode
}

export function AppShell({ user, children }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [search, setSearch] = useState('')

  const groups = useMemo(() => filterNavForRole(user.role), [user.role])

  useEffect(() => {
    const saved = localStorage.getItem('sistema.sidebarCollapsed')
    if (saved === '1') setCollapsed(true)
  }, [])

  useEffect(() => {
    localStorage.setItem('sistema.sidebarCollapsed', collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        document.getElementById('global-patient-search')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function toggleGroup(label: string) {
    setOpenGroups((prev) => ({ ...prev, [label]: !(prev[label] ?? true) }))
  }

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = search.trim()
    if (!q) return
    router.push(`/pacientes?q=${encodeURIComponent(q)}`)
  }

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside
        className={clsx(
          'sticky top-0 flex h-screen flex-col border-r border-slate-200 bg-slate-950 text-slate-100 transition-all',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <div className={clsx('border-b border-slate-800 px-3 py-4', collapsed && 'px-2')}>
          <Link href="/" className={clsx('flex items-center gap-2.5', collapsed && 'justify-center')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-consultorio.png"
              alt="Consultorio Dr. Fernando Texeira"
              className={clsx(
                'rounded-md bg-white object-contain p-1 shadow-sm',
                collapsed ? 'h-9 w-9' : 'h-10 w-10',
              )}
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-300">
                  Sistema
                </p>
                <p className="truncate text-sm font-semibold leading-snug">Consultorio</p>
              </div>
            )}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {groups.map((group) => {
            const open = openGroups[group.label] ?? true
            return (
              <div key={group.label} className="mb-3">
                {!collapsed && group.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    className="mb-1 flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-200"
                  >
                    {group.label}
                    <ChevronDown className={clsx('h-3.5 w-3.5 transition', !open && '-rotate-90')} />
                  </button>
                )}
                {(collapsed || open || group.items.length === 1) && (
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const active =
                        item.href === '/'
                          ? pathname === '/'
                          : pathname === item.href || pathname.startsWith(`${item.href}/`)
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            title={item.label}
                            className={clsx(
                              'block rounded-lg px-2.5 py-2 text-sm transition',
                              active
                                ? 'bg-teal-600/20 font-semibold text-teal-200'
                                : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                              collapsed && 'text-center text-xs',
                            )}
                          >
                            {collapsed ? item.label.slice(0, 2) : item.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
              aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={onSearchSubmit} className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="global-patient-search" className="sr-only">
                Buscar pacientes
              </label>
              <input
                id="global-patient-search"
                name="globalPatientSearch"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar pacientes… (atajo /)"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200"
              />
            </form>

            <div className="relative ml-auto">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
              >
                <UserRound className="h-4 w-4 text-slate-500" />
                <span className="hidden text-left sm:block">
                  <span className="block font-medium leading-tight">{user.name}</span>
                  <span className="block text-xs text-slate-500">{ROLE_LABELS[user.role]}</span>
                </span>
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                  <Link
                    href="/perfil"
                    className="block px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    Mi perfil
                  </Link>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => signOut({ callbackUrl: '/login' })}
                  >
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>

      {user.role === 'ADMIN' && <AdminAssistantFab />}
    </div>
  )
}
