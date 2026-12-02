'use client'

import { useMemo, useState, useTransition } from 'react'
import { bulkImportPatients, type BulkImportResult } from '@/app/actions/patient-import'
import { PATIENT_IMPORT_COLUMNS, patientImportTemplateCsv } from '@/lib/patient-import'

type DoctorOption = { id: string; name: string; email: string }

export function PatientBulkImport({ doctors }: { doctors: DoctorOption[] }) {
  const [csvText, setCsvText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [onDuplicate, setOnDuplicate] = useState<'skip' | 'update'>('skip')
  const [defaultDoctorId, setDefaultDoctorId] = useState(doctors[0]?.id ?? '')
  const [result, setResult] = useState<BulkImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const headersHelp = useMemo(
    () => PATIENT_IMPORT_COLUMNS.map((c) => c.header).join(', '),
    [],
  )

  function downloadTemplate() {
    const blob = new Blob([patientImportTemplateCsv()], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'plantilla-pacientes.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function onFile(file: File | null) {
    if (!file) return
    setFileName(file.name)
    setResult(null)
    setError(null)
    const text = await file.text()
    setCsvText(text)
  }

  function runImport() {
    if (!csvText.trim()) {
      setError('Cargá un CSV o pegá el contenido.')
      return
    }
    setError(null)
    setResult(null)
    startTransition(async () => {
      try {
        const res = await bulkImportPatients({
          csvText,
          onDuplicate,
          defaultDoctorId: defaultDoctorId || undefined,
        })
        setResult(res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo importar.')
      }
    })
  }

  return (
    <section className="mt-10 max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Importar masivo de pacientes</h2>
          <p className="mt-1 text-sm text-slate-600">
            Formato: <strong>CSV</strong> (no Excel directo). Podés exportar tu .xlsx a CSV o usar la
            plantilla. También acepta el padrón consolidado (columna <code>nombre</code> completa,
            <code>celular</code>, <code>telefono_fijo</code>, etc.). Máximo 10.000 filas.
          </p>
        </div>
        <button
          type="button"
          onClick={downloadTemplate}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Descargar plantilla CSV
        </button>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-medium">Columna</th>
              <th className="px-3 py-2 font-medium">Campo</th>
              <th className="px-3 py-2 font-medium">Notas</th>
            </tr>
          </thead>
          <tbody>
            {PATIENT_IMPORT_COLUMNS.map((c) => (
              <tr key={c.key} className="border-t border-slate-100">
                <td className="px-3 py-1.5 font-mono text-slate-800">{c.header}</td>
                <td className="px-3 py-1.5 text-slate-700">{c.key}</td>
                <td className="px-3 py-1.5 text-slate-500">
                  {c.required ? 'Obligatorio' : c.hint || 'Opcional'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">Encabezados: {headersHelp}</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Doctor por defecto</span>
          <select
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            value={defaultDoctorId}
            onChange={(e) => setDefaultDoctorId(e.target.value)}
          >
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.email})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Si la cédula ya existe</span>
          <select
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
            value={onDuplicate}
            onChange={(e) => setOnDuplicate(e.target.value as 'skip' | 'update')}
          >
            <option value="skip">Omitir fila</option>
            <option value="update">Actualizar paciente</option>
          </select>
        </label>
      </div>

      <label className="mt-4 block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Archivo CSV</span>
        <input
          type="file"
          accept=".csv,text/csv"
          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
          onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
        />
        {fileName && <span className="mt-1 block text-xs text-slate-500">{fileName}</span>}
      </label>

      <label className="mt-4 block text-sm">
        <span className="mb-1 block font-medium text-slate-700">O pegá el CSV acá</span>
        <textarea
          className="h-40 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-teal-600"
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value)
            setResult(null)
          }}
          placeholder="nombre,apellido,cedula,..."
        />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={runImport}
          disabled={pending || !csvText.trim() || !doctors.length}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-40"
        >
          {pending ? 'Importando…' : 'Importar pacientes'}
        </button>
        {!doctors.length && (
          <p className="text-sm text-red-600">Necesitás al menos un doctor activo.</p>
        )}
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {result && (
        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="font-medium text-slate-900">Resultado</p>
          <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
            <li>Creados: {result.created}</li>
            <li>Actualizados: {result.updated}</li>
            <li>Omitidos: {result.skipped}</li>
            <li>Fallidos: {result.failed.length}</li>
          </ul>
          {result.parseWarnings.length > 0 && (
            <div className="text-amber-800">
              <p className="font-medium">Avisos</p>
              <ul className="list-disc pl-5">
                {result.parseWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {result.failed.length > 0 && (
            <div className="max-h-40 overflow-y-auto text-red-700">
              <p className="font-medium">Errores por fila</p>
              <ul className="list-disc pl-5">
                {result.failed.slice(0, 50).map((f) => (
                  <li key={`${f.row}-${f.error}`}>
                    Fila {f.row}: {f.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
