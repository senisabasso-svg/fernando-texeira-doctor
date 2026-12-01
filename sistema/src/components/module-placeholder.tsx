import Link from 'next/link'
import { PageHeader } from './page-header'
import { EmptyState } from './empty-state'

type Props = {
  title: string
  description: string
  phaseHint: string
}

export function ModulePlaceholder({ title, description, phaseHint }: Props) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <EmptyState
        title="Módulo en construcción"
        description={`${phaseHint} Mientras tanto podés seguir usando el resto del sistema.`}
        action={
          <Link
            href="/"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Volver al inicio
          </Link>
        }
      />
    </div>
  )
}
