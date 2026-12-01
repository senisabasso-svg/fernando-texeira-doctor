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

const PIE_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#334155', '#7c3aed', '#0891b2']

export function PieChart({
  slices,
}: {
  slices: Array<{ label: string; value: number }>
}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1
  let angle = 0
  const paths = slices.map((slice, i) => {
    const start = angle
    const portion = (slice.value / total) * Math.PI * 2
    angle += portion
    const x1 = 50 + 40 * Math.cos(start)
    const y1 = 50 + 40 * Math.sin(start)
    const x2 = 50 + 40 * Math.cos(angle)
    const y2 = 50 + 40 * Math.sin(angle)
    const large = portion > Math.PI ? 1 : 0
    return {
      d: `M50,50 L${x1},${y1} A40,40 0 ${large} 1 ${x2},${y2} Z`,
      color: PIE_COLORS[i % PIE_COLORS.length],
      label: slice.label,
      value: slice.value,
    }
  })

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold text-slate-900">
        Distribución de ingresos por procedimiento
      </h3>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <svg viewBox="0 0 100 100" className="h-44 w-44">
          {paths.map((p) => (
            <path key={p.label} d={p.d} fill={p.color}>
              <title>{`${p.label}: ${p.value}`}</title>
            </path>
          ))}
        </svg>
        <ul className="space-y-1 text-xs text-slate-700">
          {paths.map((p) => (
            <li key={p.label} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
              <span>
                {p.label} ({Math.round((p.value / total) * 100)}%)
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
