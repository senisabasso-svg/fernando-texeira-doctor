'use client'

type Props = {
  from?: string
  to?: string
  preserve?: Record<string, string | undefined>
  action?: string
}

function isoDaysAgo(days: number) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })
}

function monthBounds(offset = 0) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0)
  return {
    from: start.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
    to: end.toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
  }
}

export function DateRangeFilter({ from, to, preserve = {}, action = '/pagos' }: Props) {
  const thisMonth = monthBounds(0)
  const lastMonth = monthBounds(-1)
  const yearStart = `${new Date().getFullYear()}-01-01`
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' })

  function href(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams()
    params.set('desde', nextFrom)
    params.set('hasta', nextTo)
    Object.entries(preserve).forEach(([k, v]) => {
      if (v) params.set(k, v)
    })
    return `${action}?${params.toString()}`
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Shortcut href={href(today, today)} label="Hoy" />
        <Shortcut href={href(isoDaysAgo(6), today)} label="7 días" />
        <Shortcut href={href(thisMonth.from, thisMonth.to)} label="Este mes" />
        <Shortcut href={href(lastMonth.from, lastMonth.to)} label="Mes pasado" />
        <Shortcut href={href(yearStart, today)} label="Este año" />
      </div>
      <form method="get" action={action} className="flex flex-wrap items-end gap-2">
        {Object.entries(preserve).map(([k, v]) =>
          v ? <input key={k} type="hidden" name={k} value={v} /> : null,
        )}
        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Desde
          <input
            type="date"
            name="desde"
            defaultValue={from}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-600">
          Hasta
          <input
            type="date"
            name="hasta"
            defaultValue={to}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
        >
          Aplicar
        </button>
      </form>
    </div>
  )
}

function Shortcut({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
    >
      {label}
    </a>
  )
}
