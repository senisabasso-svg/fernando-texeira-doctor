'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { DiscountType } from '@prisma/client'
import { createPayment } from '@/app/actions/payments'
import { PatientCombobox, type PatientOption } from './patient-combobox'
import { LineItemBuilder, type DraftLine } from './line-item-builder'
import { calcPaymentTotals } from '@/lib/billing'

type Doctor = { id: string; name: string }

type Props = {
  doctors: Doctor[]
  defaultDiscountType: DiscountType
  initialPatient?: PatientOption | null
}

export function PaymentForm({ doctors, defaultDiscountType, initialPatient }: Props) {
  const router = useRouter()
  const [patient, setPatient] = useState<PatientOption | null>(initialPatient ?? null)
  const [doctorId, setDoctorId] = useState(
    initialPatient?.doctorId || doctors[0]?.id || '',
  )
  const [lines, setLines] = useState<DraftLine[]>([])
  const [discountType, setDiscountType] = useState<DiscountType | null>(null)
  const [discountValue, setDiscountValue] = useState(0)
  const [amountReceived, setAmountReceived] = useState(0)
  const [notes, setNotes] = useState('')
  const [issuedAt, setIssuedAt] = useState(
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/Montevideo' }),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (defaultDiscountType) {
      // no auto-apply value; only type preference available when user enables discount
    }
  }, [defaultDiscountType])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!patient) {
      setError('Seleccioná un paciente.')
      return
    }
    if (lines.length === 0) {
      setError('Agregá al menos una línea.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const totals = calcPaymentTotals({
        lines,
        discountType,
        discountValue,
        amountReceived,
      })
      const result = await createPayment({
        patientId: patient.id,
        doctorId,
        issuedAt,
        discountType,
        discountValue,
        amountReceived,
        notes,
        lines: lines.map((l) => ({
          procedureId: l.procedureId ?? null,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
        clientTotals: {
          subtotal: totals.subtotal,
          total: totals.total,
          amountReceived: totals.amountReceived,
        },
      })
      router.push(`/pagos/${result.id}/comprobante`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cobro.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Paciente</span>
          <PatientCombobox
            value={patient}
            onChange={(p) => {
              setPatient(p)
              if (p?.doctorId) setDoctorId(p.doctorId)
            }}
            required
          />
        </div>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Doctor</span>
          <select
            required
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Fecha</span>
          <input
            type="date"
            value={issuedAt}
            onChange={(e) => setIssuedAt(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Notas</span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      <LineItemBuilder
        lines={lines}
        onChange={setLines}
        discountType={discountType}
        discountValue={discountValue}
        amountReceived={amountReceived}
        onDiscountTypeChange={setDiscountType}
        onDiscountValueChange={setDiscountValue}
        onAmountReceivedChange={setAmountReceived}
      />

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Guardando…' : 'Registrar cobro'}
        </button>
        <button
          type="button"
          onClick={() => router.push('/pagos')}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
