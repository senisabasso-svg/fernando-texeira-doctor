import Link from 'next/link'
import type { ReactNode } from 'react'

type Props = {
  href: string
  label: string
  value: ReactNode
  icon?: ReactNode
}

export function StatCard({ href, label, value, icon }: Props) {
  return (
    <Link
      href={href}
      className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        {icon}
      </div>
      <p className="mt-2 truncate text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl">
        {value}
      </p>
    </Link>
  )
}
