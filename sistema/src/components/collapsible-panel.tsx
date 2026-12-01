'use client'

import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'

type Props = {
  storageKey: string
  title?: string
  children: React.ReactNode
  defaultOpen?: boolean
}

export function CollapsiblePanel({
  storageKey,
  title,
  children,
  defaultOpen = true,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)

  useEffect(() => {
    const saved = localStorage.getItem(storageKey)
    if (saved === '0') setOpen(false)
    if (saved === '1') setOpen(true)
  }, [storageKey])

  function toggle() {
    setOpen((v) => {
      const next = !v
      localStorage.setItem(storageKey, next ? '1' : '0')
      return next
    })
  }

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ChevronDown className={`h-4 w-4 transition ${open ? '' : '-rotate-90'}`} />
        {title ?? (open ? 'Ocultar indicadores' : 'Mostrar indicadores')}
      </button>
      {open && children}
    </div>
  )
}
