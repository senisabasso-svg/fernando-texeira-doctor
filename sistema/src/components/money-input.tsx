'use client'

type Props = {
  id?: string
  name?: string
  value: number
  onChange: (value: number) => void
  min?: number
  step?: number
  className?: string
  required?: boolean
}

export function MoneyInput({
  id,
  name,
  value,
  onChange,
  min = 0,
  step = 0.01,
  className,
  required,
}: Props) {
  return (
    <input
      id={id}
      name={name}
      type="number"
      min={min}
      step={step}
      required={required}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className={
        className ??
        'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200'
      }
    />
  )
}
