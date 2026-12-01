import { Decimal } from '@prisma/client/runtime/library'

export type MoneyLike = Decimal | number | string | null | undefined

export function toNumber(value: MoneyLike): number {
  if (value == null) return 0
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value) || 0
  return Number(value.toString())
}

export function formatMoney(value: MoneyLike, symbol = '$'): string {
  const n = toNumber(value)
  return `${symbol}${n.toLocaleString('es-UY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function paymentBalance(total: MoneyLike, amountReceived: MoneyLike): number {
  return Math.round((toNumber(total) - toNumber(amountReceived)) * 100) / 100
}
