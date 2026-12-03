'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { signOut } from 'next-auth/react'
import clsx from 'clsx'
import { ChevronDown, Menu, Search, UserRound, X } from 'lucide-react'
import type { Role } from '@prisma/client'
import { filterNavForRole } from '@/lib/nav'
import { ROLE_LABELS } from '@/lib/roles'
import { AdminAssistantFab } from '@/components/admin-assistant-fab'
import { DevNoticeModal } from '@/components/dev-notice-modal'

type Props = {
  user: { name: string; email: string; role: Role }
  children: React.ReactNode
}

export function AppShell({ user, children }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [isMd, setIsMd] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [search, setSearch] = useState('')

  const groups = useMemo(() => filterNavForRole(user.role), [user.role])
  const compact = isMd && collapsed

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => {
      setIsMd(mq.matches)
      if (mq.matches) setMobileOpen(false)
    }
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem('sistema.sidebarCollapsed')
    if (saved === '1') setCollapsed(true)
  }, [])

  useEffect(() => {
    localStorage.setItem('sistema.sidebarCollapsed', collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
    setUserMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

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

  function toggleNav() {
    if (isMd) setCollapsed((v) => !v)
    else setMobileOpen((v) => !v)
  }

  return (
    <div className="flex min-h-dvh w-full max-w-[100vw] overflow-x-clip bg-slate-100 text-slate-900">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="app-sidebar"
        className={clsx(
          'fixed inset-y-0 left-0 z-40 flex h-dvh w-[min(18rem,86vw)] flex-col border-r border-slate-800 bg-slate-950 text-slate-100 transition-[transform,width] duration-200 ease-out',
          'md:sticky md:top-0 md:z-0 md:h-svh md:translate-x-0',
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0',
          compact ? 'md:w-[72px]' : 'md:w-64',
        )}
      >
        <div className={clsx('flex items-center gap-2 border-b border-slate-800 px-3 py-4', compact && 'md:justify-center md:px-2')}>
          <Link href="/" className={clsx('flex min-w-0 flex-1 items-center gap-2.5', compact && 'md:flex-none md:justify-center')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-consultorio.png"
              alt="Consultorio Dr. Fernando Texeira"
              className={clsx(
                'rounded-md bg-white object-contain p-1 shadow-sm',
                compact ? 'h-9 w-9' : 'h-10 w-10',
              )}
            />
            {!compact && (
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-300">
                  Sistema
                </p>
                <p className="truncate text-sm font-semibold leading-snug">Consultorio</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white md:hidden"
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overscroll-contain px-2 py-3">
          {groups.map((group) => {
            const open = openGroups[group.label] ?? true
            return (
              <div key={group.label} className="mb-3">
                {!compact && group.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    className="mb-1 flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-200"
                  >
                    {group.label}
                    <ChevronDown className={clsx('h-3.5 w-3.5 transition', !open && '-rotate-90')} />
                  </button>
                )}
                {(compact || open || group.items.length === 1) && (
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
                              'block rounded-lg px-2.5 py-2.5 text-sm transition md:py-2',
                              active
                                ? 'bg-teal-600/20 font-semibold text-teal-200'
                                : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                              compact && 'text-center text-xs',
                            )}
                          >
                            {compact ? item.label.slice(0, 2) : item.label}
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

      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
          <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
            <button
              type="button"
              onClick={toggleNav}
              className="shrink-0 rounded-lg border border-slate-200 p-2.5 text-slate-700 hover:bg-slate-50"
              aria-label={isMd ? (collapsed ? 'Expandir menú' : 'Colapsar menú') : mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={isMd ? !collapsed : mobileOpen}
              aria-controls="app-sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={onSearchSubmit} className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="global-patient-search" className="sr-only">
                Buscar pacientes
              </label>
              <input
                id="global-patient-search"
                name="globalPatientSearch"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar pacientes…"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200"
              />
            </form>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-sm hover:bg-slate-50 sm:px-3 sm:py-2"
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

        <main className="min-w-0 flex-1 overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </main>
      </div>

      <DevNoticeModal />
      {user.role === 'ADMIN' && <AdminAssistantFab />}
    </div>
  )
}
