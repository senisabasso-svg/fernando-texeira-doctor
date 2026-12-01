'use client'

type Row = {
  paciente: string
  telefono: string
  saldo: number
  ultimoPago: string
  diasDesdeUltimoPago: number | string
}

export function DebtorsExportButton({ rows }: { rows: Row[] }) {
  function exportCsv() {
    const header = ['Paciente', 'Telefono', 'Saldo', 'Ultimo pago', 'Dias desde ultimo pago']
    const lines = rows.map((r) =>
      [r.paciente, r.telefono, r.saldo, r.ultimoPago, r.diasDesdeUltimoPago]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(','),
    )
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `deudores-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button
      type="button"
      onClick={exportCsv}
      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
    >
      Exportar CSV
    </button>
  )
}
