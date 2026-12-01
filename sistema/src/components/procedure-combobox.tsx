'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { searchProcedures } from '@/app/actions/procedures'
import { toNumber } from '@/lib/money'

export type ProcedureOption = {
  id: number
  name: string
  description: string | null
  price: number
}

type Props = {
  onSelect: (procedure: ProcedureOption) => void
}

export function ProcedureCombobox({ onSelect }: Props) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<ProcedureOption[]>([])
  const [open, setOpen] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      void (async () => {
        const rows = await searchProcedures(query)
        setOptions(
          rows.map((r) => ({
            id: r.id,
            name: r.name,
            description: r.description,
            price: toNumber(r.price),
          })),
        )
        setOpen(true)
      })()
    }, 250)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Procedimiento…"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
      />
      {open && options.length > 0 && (
        <ul
          id={listId}
          className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {options.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(opt)
                  setQuery('')
                  setOpen(false)
                }}
              >
                <span>{opt.name}</span>
                <span className="text-xs text-slate-500">${opt.price.toFixed(2)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
