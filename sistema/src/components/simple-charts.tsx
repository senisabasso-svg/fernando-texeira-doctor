/** Barras horizontales genéricas (rankings de pacientes, etc.). */
export function HorizontalBarChart({
  title,
  points,
  color = '#0f766e',
  formatValue,
  emptyLabel = 'Sin datos',
}: {
  title: string
  points: Array<{ label: string; value: number; href?: string }>
  color?: string
  formatValue?: (n: number) => string
  emptyLabel?: string
}) {
  const max = Math.max(1, ...points.map((p) => p.value))
  const fmt = formatValue ?? ((n: number) => String(n))

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold text-slate-900">{title}</h3>
      {points.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">{emptyLabel}</p>
      ) : (
        <ul className="space-y-3">
          {points.map((p, i) => (
            <li key={`${p.label}-${i}`}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                {p.href ? (
                  <a href={p.href} className="truncate font-medium text-slate-800 hover:text-teal-700">
                    {i + 1}. {p.label}
                  </a>
                ) : (
                  <span className="truncate font-medium text-slate-800">
                    {i + 1}. {p.label}
                  </span>
                )}
                <span className="shrink-0 tabular-nums text-slate-600">{fmt(p.value)}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(4, (p.value / max) * 100)}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function BarCompareChart({
  points,
}: {
  points: Array<{ label: string; income: number; expense: number }>
}) {
  const max = Math.max(1, ...points.flatMap((p) => [p.income, p.expense]))
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold text-slate-900">
        Evolución mensual · ingresos vs egresos
      </h3>
      <div className="flex h-56 items-end gap-3">
        {points.map((p) => (
          <div key={p.label} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex h-44 w-full items-end justify-center gap-1">
              <div
                className="w-3 rounded-t bg-emerald-500"
                style={{ height: `${(p.income / max) * 100}%` }}
                title={`Ingresos ${p.income}`}
              />
              <div
                className="w-3 rounded-t bg-rose-400"
                style={{ height: `${(p.expense / max) * 100}%` }}
                title={`Egresos ${p.expense}`}
              />
            </div>
            <span className="text-[10px] text-slate-500">{p.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Ingresos
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm bg-rose-400" /> Egresos
        </span>
      </div>
    </div>
  )
}

const PIE_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#334155', '#7c3aed', '#0891b2', '#db2777']

function polar(cx: number, cy: number, r: number, a: number) {
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

export function PieChart({
  slices,
  title = 'Distribución de ingresos por procedimiento',
  donut = false,
  centerLabel,
  emptyLabel = 'Sin datos en el período.',
  colors,
}: {
  slices: Array<{ label: string; value: number }>
  title?: string
  /** Anillo (donut) en lugar de pizza sólida */
  donut?: boolean
  centerLabel?: string
  emptyLabel?: string
  colors?: string[]
}) {
  const palette = colors?.length ? colors : PIE_COLORS
  const usable = slices.filter((s) => s.value > 0)
  const total = usable.reduce((s, x) => s + x.value, 0)

  if (!usable.length || total <= 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-4 text-sm font-semibold text-slate-900">{title}</h3>
        <p className="py-10 text-center text-sm text-slate-500">{emptyLabel}</p>
      </div>
    )
  }

  const outer = 42
  const inner = donut ? 24 : 0
  let angle = -Math.PI / 2
  const paths = usable.map((slice, i) => {
    const start = angle
    const portion = (slice.value / total) * Math.PI * 2
    angle += portion
    const end = angle
    const large = portion > Math.PI ? 1 : 0
    const o1 = polar(50, 50, outer, start)
    const o2 = polar(50, 50, outer, end)
    let d: string
    if (donut && inner > 0) {
      const i1 = polar(50, 50, inner, end)
      const i2 = polar(50, 50, inner, start)
      d = [
        `M ${o1.x} ${o1.y}`,
        `A ${outer} ${outer} 0 ${large} 1 ${o2.x} ${o2.y}`,
        `L ${i1.x} ${i1.y}`,
        `A ${inner} ${inner} 0 ${large} 0 ${i2.x} ${i2.y}`,
        'Z',
      ].join(' ')
    } else {
      d = `M50,50 L${o1.x},${o1.y} A${outer},${outer} 0 ${large} 1 ${o2.x},${o2.y} Z`
    }
    return {
      d,
      color: palette[i % palette.length]!,
      label: slice.label,
      value: slice.value,
      pctRaw: (slice.value / total) * 100,
    }
  })

  function formatPct(pctRaw: number) {
    if (pctRaw > 0 && pctRaw < 1) return '<1%'
    // Nunca redondear a 100% si hay más de una porción (BUG-17 / RA-01)
    if (usable.length > 1 && pctRaw >= 99.5 && pctRaw < 100) return `${pctRaw.toFixed(1)}%`
    if (pctRaw === 100 || (usable.length === 1 && pctRaw >= 99.5)) return '100%'
    return `${pctRaw.toFixed(1)}%`
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold text-slate-900">{title}</h3>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="relative">
          <svg viewBox="0 0 100 100" className="h-44 w-44 drop-shadow-sm">
            {paths.map((p) => (
              <path key={p.label} d={p.d} fill={p.color} className="transition-opacity hover:opacity-90">
                <title>{`${p.label}: ${p.value} (${formatPct(p.pctRaw)})`}</title>
              </path>
            ))}
          </svg>
          {donut && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-lg font-semibold tabular-nums text-slate-900">{total}</span>
              <span className="max-w-[4.5rem] text-[10px] leading-tight text-slate-500">
                {centerLabel ?? 'total'}
              </span>
            </div>
          )}
        </div>
        <ul className="w-full space-y-1.5 text-xs text-slate-700 sm:flex-1">
          {paths.map((p) => (
            <li key={p.label} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="truncate">{p.label}</span>
              </span>
              <span className="shrink-0 tabular-nums text-slate-500">
                {p.value} · {formatPct(p.pctRaw)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
