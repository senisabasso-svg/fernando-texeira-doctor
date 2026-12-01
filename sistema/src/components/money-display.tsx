import { formatMoney, type MoneyLike } from '@/lib/money'

type Props = {
  value: MoneyLike
  symbol?: string
  className?: string
  emphasize?: boolean
}

export function MoneyDisplay({ value, symbol = '$', className, emphasize }: Props) {
  const n = typeof value === 'number' ? value : Number(value ?? 0)
  const tone =
    emphasize && n > 0
      ? 'font-semibold text-amber-700'
      : emphasize && n === 0
        ? 'font-medium text-emerald-700'
        : 'text-slate-900'

  return <span className={className ?? tone}>{formatMoney(value, symbol)}</span>
}
