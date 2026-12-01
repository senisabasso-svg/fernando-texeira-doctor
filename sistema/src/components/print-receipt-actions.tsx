'use client'

export function PrintReceiptActions({ paymentId }: { paymentId: number }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
      >
        Imprimir / PDF
      </button>
      <a
        href="/pagos"
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
      >
        Volver a pagos
      </a>
      <a
        href={`/pagos/nuevo`}
        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
      >
        Nuevo cobro
      </a>
      <span className="self-center text-xs text-slate-500">Comprobante #{paymentId}</span>
    </div>
  )
}
