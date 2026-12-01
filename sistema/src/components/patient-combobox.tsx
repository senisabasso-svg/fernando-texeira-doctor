'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { searchPatients } from '@/app/actions/patients'

export type PatientOption = {
  id: number
  firstName: string
  lastName: string
  documentId?: string | null
  phone?: string | null
  doctorId: string
}

type Props = {
  value: PatientOption | null
  onChange: (patient: PatientOption | null) => void
  name?: string
  required?: boolean
  allowCreateLink?: boolean
}

export function PatientCombobox({
  value,
  onChange,
  name = 'patientId',
  required,
  allowCreateLink = true,
}: Props) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<PatientOption[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (value) {
      setQuery(`${value.lastName}, ${value.firstName}`)
    }
  }, [value])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!query.trim() || (value && query === `${value.lastName}, ${value.firstName}`)) {
      setOptions([])
      return
    }

    debounceRef.current = setTimeout(() => {
      void (async () => {
        setBusy(true)
        try {
          const rows = await searchPatients(query)
          setOptions(rows)
          setOpen(true)
        } finally {
          setBusy(false)
        }
      })()
    }, 280)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, value])

  return (
    <div className="relative grid gap-1.5">
      <input type="hidden" name={name} value={value?.id ?? ''} required={required} />
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          if (value) onChange(null)
        }}
        onFocus={() => options.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Buscar por nombre, cédula o N° historia…"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-200"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
      />
      {busy && <p className="text-xs text-slate-500">Buscando…</p>}
      {open && options.length > 0 && (
        <ul
          id={listId}
          className="absolute top-full z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {options.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                className="flex w-full flex-col px-3 py-2 text-left text-sm hover:bg-slate-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(opt)
                  setQuery(`${opt.lastName}, ${opt.firstName}`)
                  setOpen(false)
                }}
              >
                <span className="font-medium text-slate-900">
                  {opt.lastName}, {opt.firstName}
                </span>
                <span className="text-xs text-slate-500">
                  Historia #{opt.id}
                  {opt.documentId ? ` · CI ${opt.documentId}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {allowCreateLink && (
        <Link href="/pacientes/nuevo" className="text-xs font-medium text-teal-700 hover:underline">
          Crear paciente nuevo
        </Link>
      )}
    </div>
  )
}
