'use client'

type Props = {
  filename: string
  rows: Array<Record<string, string | number>>
}

export function ReportExportButtons({ filename, rows }: Props) {
  function exportCsv() {
    if (rows.length === 0) return
    const headers = Object.keys(rows[0])
    const lines = rows.map((row) =>
      headers.map((h) => `"${String(row[h] ?? '').replaceAll('"', '""')}"`).join(','),
    )
    const csv = [headers.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filename}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        onClick={exportCsv}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
      >
        Exportar CSV
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
      >
        Exportar PDF
      </button>
    </div>
  )
}
