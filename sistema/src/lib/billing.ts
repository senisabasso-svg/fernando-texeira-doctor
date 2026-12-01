import { DiscountType } from '@prisma/client'

export type LineInput = {
  procedureId?: number | null
  description: string
  quantity: number
  unitPrice: number
}

export function calcLineTotal(quantity: number, unitPrice: number) {
  return roundMoney(quantity * unitPrice)
}

export function calcSubtotal(lines: LineInput[]) {
  return roundMoney(lines.reduce((sum, l) => sum + calcLineTotal(l.quantity, l.unitPrice), 0))
}

export function calcDiscountAmount(
  subtotal: number,
  discountType: DiscountType | null | undefined,
  discountValue: number,
) {
  if (!discountType || !discountValue) return 0
  if (discountType === 'PERCENTAGE') {
    return roundMoney((subtotal * discountValue) / 100)
  }
  return roundMoney(Math.min(discountValue, subtotal))
}

export function calcPaymentTotals(input: {
  lines: LineInput[]
  discountType?: DiscountType | null
  discountValue?: number
  amountReceived?: number
}) {
  const subtotal = calcSubtotal(input.lines)
  const discountValue = input.discountValue ?? 0
  const discountAmount = calcDiscountAmount(subtotal, input.discountType, discountValue)
  const total = roundMoney(Math.max(0, subtotal - discountAmount))
  const amountReceived = roundMoney(input.amountReceived ?? 0)
  const balance = roundMoney(total - amountReceived)
  return { subtotal, discountAmount, total, amountReceived, balance }
}

export function roundMoney(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}
