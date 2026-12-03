import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { AgentSectionNav } from '@/components/agent-section-nav'

const RULES = [
  {
    title: 'Nombre obligatorio',
    body: 'El agente no puede agendar ni crear pacientes con placeholders (“Paciente WhatsApp”). Si falta el nombre, debe pedirlo y la tool responde NEED_NAME.',
  },
  {
    title: 'Teléfono obligatorio',
    body: 'En WhatsApp se usa el número del chat. En web debe pedirlo. Sin teléfono la tool responde NEED_PHONE y no agenda.',
  },
  {
    title: 'Buscar paciente existente',
    body: 'Antes de crear, se busca por variantes del teléfono. Si ya existe, se reutiliza la ficha (y se completa el nombre si era placeholder).',
  },
  {
    title: 'Confirmación antes de book',
    body: 'Debe proponer horario, esperar OK del paciente y recién ahí llamar book_appointment. No confirmar sin ok:true.',
  },
  {
    title: 'Un turno por defecto',
    body: 'Si ya hay turnos futuros, HAS_EXISTING obliga a preguntar y esperar el próximo mensaje. Reschedule cancela solo un appointmentId (atómico).',
  },
  {
    title: 'Contexto editable',
    body: 'Horarios, precios, servicios y tonos se editan en la pestaña Contexto. Las reglas de seguridad (no diagnosticar, etc.) están fijas en código.',
  },
]

export default async function AgenteParametrosPage() {
  await requireRole('ADMIN')

  return (
    <div>
      <PageHeader
        title="Agente"
        description="Parámetros operativos del bot (WhatsApp / web). Parte está fijada en código por seguridad; el conocimiento editable vive en Contexto."
      />
      <AgentSectionNav />
      <div className="grid gap-3 md:grid-cols-2">
        {RULES.map((rule) => (
          <article key={rule.title} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">{rule.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{rule.body}</p>
          </article>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-500">
        El chat interno del staff (consultas a la agenda/padrón) sigue en{' '}
        <a href="/asistente" className="font-medium text-slate-800 underline">
          Asistente IA
        </a>
        .
      </p>
    </div>
  )
}
