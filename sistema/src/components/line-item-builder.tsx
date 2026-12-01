'use client'

import { useMemo, useState } from 'react'
import { ProcedureCombobox } from './procedure-combobox'
import { MoneyInput } from './money-input'
import { MoneyDisplay } from './money-display'
import { calcLineTotal, calcPaymentTotals } from '@/lib/billing'
import type { DiscountType } from '@prisma/client'

export type DraftLine = {
  key: string
  procedureId?: number | null
  description: string
  quantity: number
  unitPrice: number
}

type Props = {
  lines: DraftLine[]
  onChange: (lines: DraftLine[]) => void
  discountType: DiscountType | null
  discountValue: number
  amountReceived: number
  onDiscountTypeChange: (v: DiscountType | null) => void
  onDiscountValueChange: (v: number) => void
  onAmountReceivedChange: (v: number) => void
}

export function LineItemBuilder({
  lines,
  onChange,
  discountType,
  discountValue,
  amountReceived,
  onDiscountTypeChange,
  onDiscountValueChange,
  onAmountReceivedChange,
}: Props) {
  const [freeDesc, setFreeDesc] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState(0)
  const [pendingProcedureId, setPendingProcedureId] = useState<number | null>(null)

  const totals = useMemo(
    () =>
      calcPaymentTotals({
        lines,
        discountType,
        discountValue,
        amountReceived,
      }),
    [lines, discountType, discountValue, amountReceived],
  )

  function addLine() {
    const description = freeDesc.trim()
    if (!description) return
    onChange([
      ...lines,
      {
        key: `${Date.now()}-${Math.random()}`,
        procedureId: pendingProcedureId,
        description,
        quantity: qty,
        unitPrice: price,
      },
    ])
    setFreeDesc('')
    setQty(1)
    setPrice(0)
    setPendingProcedureId(null)
  }

  return (
    <div className="grid gap-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Agregar línea</h3>
        <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr_100px_120px_auto]">
          <ProcedureCombobox
            onSelect={(p) => {
              setFreeDesc(p.name)
              setPrice(p.price)
              setPendingProcedureId(p.id)
            }}
          />
          <input
            value={freeDesc}
            onChange={(e) => {
              setFreeDesc(e.target.value)
              setPendingProcedureId(null)
            }}
            placeholder="Descripción (o línea libre)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            aria-label="Cantidad"
          />
          <MoneyInput value={price} onChange={setPrice} />
          <button
            type="button"
            onClick={addLine}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
          >
            Agregar
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Procedimiento</th>
              <th className="px-3 py-2">Cantidad</th>
              <th className="px-3 py-2">Precio unit.</th>
              <th className="px-3 py-2">Subtotal</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  Todavía no hay líneas.
                </td>
              </tr>
            ) : (
              lines.map((line) => (
                <tr key={line.key} className="border-t border-slate-100">
                  <td className="px-3 py-2">{line.description}</td>
                  <td className="px-3 py-2">{line.quantity}</td>
                  <td className="px-3 py-2">
                    <MoneyDisplay value={line.unitPrice} />
                  </td>
                  <td className="px-3 py-2">
                    <MoneyDisplay value={calcLineTotal(line.quantity, line.unitPrice)} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      className="text-xs font-medium text-red-700 hover:underline"
                      onClick={() => onChange(lines.filter((l) => l.key !== line.key))}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="ml-auto grid w-full max-w-md gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
        <Row label="Subtotal" value={<MoneyDisplay value={totals.subtotal} />} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600">Descuento</span>
          <div className="flex items-center gap-2">
            <select
              value={discountType ?? ''}
              onChange={(e) =>
                onDiscountTypeChange(
                  e.target.value ? (e.target.value as DiscountType) : null,
                )
              }
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="">Sin descuento</option>
              <option value="PERCENTAGE">%</option>
              <option value="AMOUNT">Monto</option>
            </select>
            <MoneyInput
              value={discountValue}
              onChange={onDiscountValueChange}
              className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            />
          </div>
        </div>
        <Row label="Descuento aplicado" value={<MoneyDisplay value={totals.discountAmount} />} />
        <Row label="TOTAL" value={<MoneyDisplay value={totals.total} />} strong />
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600">Monto recibido</span>
          <MoneyInput
            value={amountReceived}
            onChange={onAmountReceivedChange}
            className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </div>
        <Row label="SALDO" value={<MoneyDisplay value={totals.balance} emphasize />} strong />
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: React.ReactNode
  strong?: boolean
}) {
  return (
    <div className={`flex items-center justify-between ${strong ? 'font-semibold' : ''}`}>
      <span className="text-slate-600">{label}</span>
      <span>{value}</span>
    </div>
  )
}
