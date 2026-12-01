'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { registerAdditionalPayment, voidPayment } from '@/app/actions/payments'
import { ConfirmDialog } from './confirm-dialog'
import { MoneyInput } from './money-input'

export function PaymentRowActions({
  paymentId,
  canVoid,
  patientName,
}: {
  paymentId: number
  canVoid: boolean
  patientName: string
}) {
  const router = useRouter()
  const [extraOpen, setExtraOpen] = useState(false)
  const [voidOpen, setVoidOpen] = useState(false)
  const [amount, setAmount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onExtra() {
    setBusy(true)
    setError(null)
    try {
      await registerAdditionalPayment({ paymentId, amount })
      setExtraOpen(false)
      setAmount(0)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar.')
    } finally {
      setBusy(false)
    }
  }

  async function onVoid() {
    setBusy(true)
    try {
      await voidPayment(paymentId)
      setVoidOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo anular.')
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 text-xs font-medium">
        <a href={`/pagos/${paymentId}/comprobante`} className="text-teal-700 hover:underline">
          Comprobante
        </a>
        <button type="button" className="text-slate-700 hover:underline" onClick={() => setExtraOpen(true)}>
          Pago adicional
        </button>
        {canVoid && (
          <button type="button" className="text-red-700 hover:underline" onClick={() => setVoidOpen(true)}>
            Anular
          </button>
        )}
      </div>

      {extraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="font-semibold">Registrar pago adicional</h3>
            <p className="mt-1 text-sm text-slate-600">Comprobante #{paymentId}</p>
            <div className="mt-4">
              <MoneyInput value={amount} onChange={setAmount} />
            </div>
            {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setExtraOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy || amount <= 0}
                onClick={() => void onExtra()}
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={voidOpen}
        title="Anular comprobante"
        description={`Vas a anular el comprobante #${paymentId} de ${patientName}. Es un borrado lógico.`}
        confirmLabel="Anular"
        danger
        busy={busy}
        onCancel={() => setVoidOpen(false)}
        onConfirm={() => void onVoid()}
      />
    </>
  )
}
