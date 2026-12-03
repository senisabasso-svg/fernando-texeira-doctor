import Link from 'next/link'
import { calcAge, formatDate } from '@/lib/dates'
import { MoneyDisplay } from './money-display'
import { WhatsAppButton } from './whatsapp-button'
import { patientFullName } from '@/lib/patients'

type Props = {
  patient: {
    id: number
    firstName: string
    lastName: string
    birthDate: Date | null
    phone: string | null
    doctor: { name: string }
  }
  balance: number
  activeTab: 'datos' | 'historia' | 'turnos' | 'pagos' | 'fotos'
}

export function PatientProfileHeader({ patient, balance, activeTab }: Props) {
  const age = calcAge(patient.birthDate)
  const tabs = [
    { key: 'datos' as const, href: `/pacientes/${patient.id}`, label: 'Datos' },
    { key: 'historia' as const, href: `/pacientes/${patient.id}/historia`, label: 'Historia' },
    { key: 'turnos' as const, href: `/pacientes/${patient.id}/turnos`, label: 'Turnos' },
    { key: 'pagos' as const, href: `/pacientes/${patient.id}/pagos`, label: 'Pagos' },
    { key: 'fotos' as const, href: `/pacientes/${patient.id}/fotos`, label: 'Fotos' },
  ]

  return (
    <div className="mb-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Historia #{patient.id}
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              {patientFullName(patient)}
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span>{age != null ? `${age} años` : 'Edad no cargada'}</span>
              {patient.birthDate && <span>Nac. {formatDate(patient.birthDate)}</span>}
              <span>Dr/a. {patient.doctor.name}</span>
              {patient.phone && <span>{patient.phone}</span>}
            </div>
            <div className="mt-3">
              <WhatsAppButton
                phone={patient.phone}
                message={`Hola ${patient.firstName}, te escribimos desde el consultorio.`}
              />
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Saldo pendiente
            </p>
            <p className="mt-1 text-2xl">
              <MoneyDisplay value={balance} emphasize />
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Link
            href={`/agenda?nuevo=1&paciente=${patient.id}`}
            className="rounded-lg bg-slate-900 px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-slate-800 sm:py-2"
          >
            Agendar turno
          </Link>
          <Link
            href={`/pagos/nuevo?paciente=${patient.id}`}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50 sm:py-2"
          >
            Registrar cobro
          </Link>
          <Link
            href={`/pacientes/${patient.id}/editar`}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 sm:py-2"
          >
            Editar
          </Link>
        </div>
      </div>

      <div className="mt-4 -mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex min-w-max gap-1 border-b border-slate-200">
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={
                activeTab === tab.key
                  ? 'border-b-2 border-teal-600 px-3 py-2.5 text-sm font-semibold text-teal-800 sm:px-4'
                  : 'px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 sm:px-4'
              }
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
