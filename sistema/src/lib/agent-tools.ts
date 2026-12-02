import {
  adminCountAppointments,
  adminGetClinicStats,
  adminGetPatientSummary,
  adminListDayAgenda,
  adminListPatientAppointments,
  bookAppointment,
  cancelAppointmentForPhone,
  findOrCreatePatient,
  getClinicScheduleInfo,
  listAppointmentsForPhone,
  listAvailableSlots,
  searchPatientsForAgent,
} from '@/lib/agent-clinic'

export type AgentToolMode = 'public' | 'admin'

type JsonSchema = {
  type: string
  description?: string
  properties?: Record<string, JsonSchema>
  required?: string[]
  items?: JsonSchema
  enum?: string[]
}

type FunctionDeclaration = {
  name: string
  description: string
  parameters: JsonSchema
}

const publicTools: FunctionDeclaration[] = [
  {
    name: 'get_clinic_schedule',
    description: 'Obtiene horarios laborables, dirección y fecha de hoy del consultorio.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'list_available_slots',
    description:
      'Lista horarios libres para una fecha (YYYY-MM-DD). Usalo antes de ofrecer o confirmar un turno.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Fecha YYYY-MM-DD' },
        durationMinutes: { type: 'number', description: 'Duración estimada en minutos' },
      },
      required: ['date'],
    },
  },
  {
    name: 'find_or_create_patient',
    description:
      'Busca o crea el paciente con nombre y teléfono. Preferí el teléfono del chat de WhatsApp si está disponible.',
    parameters: {
      type: 'object',
      properties: {
        fullName: { type: 'string', description: 'Nombre y apellido' },
        firstName: { type: 'string' },
        lastName: { type: 'string' },
        phone: { type: 'string', description: 'Teléfono del paciente' },
        reason: { type: 'string', description: 'Motivo de consulta' },
      },
    },
  },
  {
    name: 'book_appointment',
    description:
      'Agenda un turno REAL. Primero proponé el horario al paciente y recién después de su OK llamá esta tool. Si ya tiene turnos futuros, responde needsDecision (no crea): preguntá si quiere cambiar o sumar. Para “cambiame/cambiar/pasame a…” usá mode=reschedule o replaceExisting=true (cancela los otros futuros). Para quedar con más de un turno usá mode=additional. Nunca digas confirmado sin ok:true.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        startTime: { type: 'string', description: 'HH:mm' },
        endTime: { type: 'string', description: 'HH:mm opcional' },
        durationMinutes: { type: 'number' },
        reason: { type: 'string', description: 'Motivo: blanqueamiento, evaluación, etc.' },
        notes: { type: 'string' },
        patientId: { type: 'number' },
        fullName: { type: 'string' },
        firstName: { type: 'string' },
        lastName: { type: 'string' },
        phone: { type: 'string' },
        mode: {
          type: 'string',
          enum: ['new', 'reschedule', 'additional'],
          description:
            'new=alta; reschedule=cambiar (cancela previos); additional=sumar otro turno explícitamente',
        },
        replaceExisting: {
          type: 'boolean',
          description: 'true = cancela turnos futuros previos y agenda el nuevo (igual que mode=reschedule)',
        },
        allowAdditional: {
          type: 'boolean',
          description: 'true = permite un turno extra además de los que ya tiene',
        },
      },
      required: ['date', 'startTime'],
    },
  },
  {
    name: 'list_my_appointments',
    description: 'Lista próximos turnos del paciente según teléfono.',
    parameters: {
      type: 'object',
      properties: {
        phone: { type: 'string' },
      },
    },
  },
  {
    name: 'cancel_appointment',
    description: 'Cancela un turno existente del paciente (por id + teléfono).',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'number' },
        phone: { type: 'string' },
      },
      required: ['appointmentId'],
    },
  },
]

const adminTools: FunctionDeclaration[] = [
  {
    name: 'search_patients',
    description: 'Busca pacientes por nombre, cédula o teléfono.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_patient_summary',
    description: 'Ficha resumida: datos, últimos turnos, pagos y saldo.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'number' },
      },
      required: ['patientId'],
    },
  },
  {
    name: 'count_appointments',
    description:
      'Cuenta turnos en un rango o año (ej. cuántos turnos tuvo un paciente este año). Pasá patientId y year o from/to.',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'YYYY-MM-DD' },
        to: { type: 'string', description: 'YYYY-MM-DD' },
        year: { type: 'number', description: 'Año calendario, ej. 2026' },
        patientId: { type: 'number' },
        status: {
          type: 'string',
          enum: ['SCHEDULED', 'CONFIRMED', 'ATTENDED', 'NO_SHOW', 'CANCELLED'],
        },
      },
    },
  },
  {
    name: 'list_patient_appointments',
    description:
      'Lista turnos de un paciente (por patientId o query nombre/tel). Ideal para “qué fecha tenía turno X” o historial del año. Si hay varios matches, pedí aclaración.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'number' },
        query: { type: 'string', description: 'Nombre, cédula o teléfono' },
        from: { type: 'string', description: 'YYYY-MM-DD' },
        to: { type: 'string', description: 'YYYY-MM-DD' },
        year: { type: 'number' },
        includeCancelled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'list_day_agenda',
    description: 'Agenda de un día concreto.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['date'],
    },
  },
  {
    name: 'get_clinic_schedule',
    description: 'Configuración de horarios del consultorio.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_clinic_stats',
    description:
      'Totales del sistema: pacientes registrados (padrón), con teléfono, turnos de hoy, turnos del año, cantidad de deudores y deuda total. Usala para “¿cuántos pacientes tenemos?” u otras métricas globales.',
    parameters: { type: 'object', properties: {} },
  },
]

export function getToolDeclarations(mode: AgentToolMode): FunctionDeclaration[] {
  return mode === 'admin' ? adminTools : publicTools
}

export type ToolContext = {
  contactPhone?: string | null
}

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
  mode: AgentToolMode,
): Promise<unknown> {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : undefined)
  const num = (k: string) => (typeof args[k] === 'number' ? (args[k] as number) : undefined)

  try {
    if (mode === 'public') {
      switch (name) {
        case 'get_clinic_schedule':
          return await getClinicScheduleInfo()
        case 'list_available_slots':
          return await listAvailableSlots({
            date: str('date') || '',
            durationMinutes: num('durationMinutes'),
          })
        case 'find_or_create_patient': {
          const result = await findOrCreatePatient({
            fullName: str('fullName'),
            firstName: str('firstName'),
            lastName: str('lastName'),
            phone: str('phone'),
            reason: str('reason'),
            contactPhone: ctx.contactPhone || undefined,
          })
          return {
            created: result.created,
            patient: {
              id: result.patient.id,
              firstName: result.patient.firstName,
              lastName: result.patient.lastName,
              phone: result.patient.phone,
            },
          }
        }
        case 'book_appointment':
          return await bookAppointment({
            date: str('date') || '',
            startTime: str('startTime') || '',
            endTime: str('endTime'),
            durationMinutes: num('durationMinutes'),
            reason: str('reason'),
            notes: str('notes'),
            patientId: num('patientId'),
            fullName: str('fullName'),
            firstName: str('firstName'),
            lastName: str('lastName'),
            phone: str('phone'),
            contactPhone: ctx.contactPhone || undefined,
            mode: str('mode') as 'new' | 'reschedule' | 'additional' | undefined,
            replaceExisting: typeof args.replaceExisting === 'boolean' ? args.replaceExisting : undefined,
            allowAdditional: typeof args.allowAdditional === 'boolean' ? args.allowAdditional : undefined,
          })
        case 'list_my_appointments':
          return await listAppointmentsForPhone(str('phone') || ctx.contactPhone || '')
        case 'cancel_appointment': {
          const id = num('appointmentId')
          if (!id) return { ok: false, error: 'Falta appointmentId' }
          return await cancelAppointmentForPhone(id, str('phone') || ctx.contactPhone || '')
        }
        default:
          return { error: `Tool desconocida: ${name}` }
      }
    }

    switch (name) {
      case 'search_patients': {
        const rows = await searchPatientsForAgent(str('query') || '')
        return {
          results: rows.map((p) => ({
            id: p.id,
            name: `${p.firstName} ${p.lastName}`.trim(),
            phone: p.phone,
            documentId: p.documentId,
          })),
        }
      }
      case 'get_patient_summary': {
        const id = num('patientId')
        if (!id) return { ok: false, error: 'Falta patientId' }
        return await adminGetPatientSummary(id)
      }
      case 'count_appointments':
        return await adminCountAppointments({
          from: str('from'),
          to: str('to'),
          year: num('year'),
          patientId: num('patientId'),
          status: str('status') as
            | 'SCHEDULED'
            | 'CONFIRMED'
            | 'ATTENDED'
            | 'NO_SHOW'
            | 'CANCELLED'
            | undefined,
        })
      case 'list_patient_appointments':
        return await adminListPatientAppointments({
          patientId: num('patientId'),
          query: str('query'),
          from: str('from'),
          to: str('to'),
          year: num('year'),
          includeCancelled:
            typeof args.includeCancelled === 'boolean' ? args.includeCancelled : undefined,
        })
      case 'list_day_agenda':
        return await adminListDayAgenda(str('date') || '')
      case 'get_clinic_schedule':
        return await getClinicScheduleInfo()
      case 'get_clinic_stats':
        return await adminGetClinicStats()
      default:
        return { error: `Tool desconocida: ${name}` }
    }
  } catch (err) {
    console.error(`[agent-tools] ${name} failed`, err)
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Error interno al ejecutar la herramienta',
    }
  }
}
