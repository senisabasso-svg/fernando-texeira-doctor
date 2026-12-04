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
  guessDurationMinutes,
  listAppointmentsForPhone,
  listAvailableSlots,
  searchPatientsForAgent,
} from '@/lib/agent-clinic'
import {
  bindSessionPhone,
  getBoundPhone,
  resolveTrustedPhone,
  type AgentChannel,
} from '@/lib/agent-session-bind'
import { minutesToTime, parseTimeToMinutes } from '@/lib/settings'

export type AgentToolMode = 'public' | 'admin'

const FORBIDDEN_NO_TRUSTED_PHONE = {
  ok: false as const,
  code: 'FORBIDDEN' as const,
  error:
    'No hay identidad de sesión confiable para esta acción. En WhatsApp usá el número del chat; en web primero agendá o registrá tu celular en esta conversación. No se puede cancelar ni listar turnos con el teléfono de otra persona.',
}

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
      'Lista horarios libres para una fecha (YYYY-MM-DD). OBLIGATORIO llamarlo antes de ofrecer o confirmar un turno. Los slots que devuelve son los ÚNICOS que podés usar en book_appointment. Siempre pasá durationMinutes según el motivo: evaluación/primera vez 15, ortodoncia/limpieza 15–30, blanqueamiento 60, extracción/resinas 30.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Fecha YYYY-MM-DD' },
        durationMinutes: {
          type: 'number',
          description:
            'Duración en minutos según motivo (evaluación 15, blanqueamiento 60, ortodoncia/limpieza 30, extracción/resinas 30). Pasalo siempre.',
        },
        reason: {
          type: 'string',
          description: 'Motivo (evaluación, ortodoncia, etc.) para alinear la duración si no pasás durationMinutes.',
        },
      },
      required: ['date'],
    },
  },
  {
    name: 'find_or_create_patient',
    description:
      'Busca paciente por teléfono (no crea ficha). OBLIGATORIO pasar nombre y apellido reales. Si pendingCreate=true, la ficha se creará recién al confirmar book_appointment. Si NEED_NAME / NEED_PHONE, pedí eso al paciente.',
    parameters: {
      type: 'object',
      properties: {
        fullName: { type: 'string', description: 'Nombre y apellido reales del paciente' },
        firstName: { type: 'string' },
        lastName: { type: 'string' },
        phone: { type: 'string', description: 'Teléfono (opcional si hay WhatsApp del chat)' },
        reason: { type: 'string', description: 'Motivo de consulta' },
      },
      required: ['fullName'],
    },
  },
  {
    name: 'book_appointment',
    description:
      'Agenda un turno REAL. REQUIERE haber llamado list_available_slots primero y que el startTime esté en la lista de esa sesión (NEED_CONFIRM si no). Requiere nombre real (fullName) y teléfono del chat. Devuelve SCHEDULE_CHANGED si la duración excede el slot consultado — en ese caso volvé a llamar list_available_slots con el durationMinutes correcto y confirmá con el paciente. Si HAS_EXISTING: preguntá al paciente y NO vuelvas a llamar en el mismo turno de tools. Reschedule solo tras “cambialo/pasame” + appointmentId (cancela SOLO ese). Additional solo tras “los dos/sumalo”. Nunca confirmes sin ok:true.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        startTime: { type: 'string', description: 'HH:mm' },
        endTime: { type: 'string', description: 'HH:mm opcional' },
        durationMinutes: { type: 'number' },
        reason: { type: 'string', description: 'Motivo: blanqueamiento, evaluación, etc.' },
        notes: { type: 'string' },
        patientId: { type: 'number', description: 'Solo si viene de find_or_create_patient del mismo teléfono' },
        fullName: { type: 'string', description: 'Nombre y apellido reales (obligatorio si es paciente nuevo o placeholder)' },
        firstName: { type: 'string' },
        lastName: { type: 'string' },
        phone: { type: 'string' },
        appointmentId: {
          type: 'number',
          description: 'En mode=reschedule: id del turno a cancelar (de existing). Obligatorio si hay más de uno.',
        },
        mode: {
          type: 'string',
          enum: ['new', 'reschedule', 'additional'],
          description:
            'new=alta; reschedule=cambiar UN turno (appointmentId); additional=sumar otro tras confirmación',
        },
        replaceExisting: {
          type: 'boolean',
          description: 'Alias de mode=reschedule (cancela solo appointmentId / el único futuro)',
        },
        allowAdditional: {
          type: 'boolean',
          description: 'true = permite un turno extra además de los que ya tiene',
        },
      },
      required: ['date', 'startTime', 'fullName'],
    },
  },
  {
    name: 'list_my_appointments',
    description:
      'Lista fichas y próximos turnos de ESTA sesión (WhatsApp = número del chat; web = celular ya vinculado al agendar). NUNCA pases el teléfono de otra persona: el backend lo ignora. Usala si preguntan “¿tengo turno?”, nombre, día u hora.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'cancel_appointment',
    description:
      'Cancela un turno de ESTA sesión (por appointmentId). La identidad es solo la del chat/sesión vinculada; NUNCA pidas ni uses el teléfono de otra persona.',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'number' },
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
  /** Último mensaje del usuario (gate reschedule/additional). */
  lastUserText?: string | null
  /** Id de sesión web (`web:…`) o WhatsApp (`wa:…`) para bind y audit. */
  sessionId?: string | null
  channel?: AgentChannel | null
}

/**
 * True si la tool ya mutó agenda/ficha y no se debe cambiar de modelo Gemini
 * (evita re-book / re-cancel al reiniciar el historial en el fallback).
 */
export function toolHadSideEffect(name: string, result: unknown): boolean {
  if (!result || typeof result !== 'object') return false
  const r = result as Record<string, unknown>
  if (name === 'book_appointment') {
    // ok:true = create, alreadyExists o post-reschedule; no reiniciar modelo.
    return r.ok === true
  }
  if (name === 'cancel_appointment') {
    return r.ok === true
  }
  if (name === 'find_or_create_patient') {
    return r.ok === true && r.created === true
  }
  return false
}

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
  mode: AgentToolMode,
): Promise<unknown> {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : undefined)
  const num = (k: string) => {
    const v = args[k]
    if (typeof v === 'number' && Number.isFinite(v)) return v
    if (typeof v === 'string' && v.trim() !== '') {
      const n = Number(v)
      return Number.isFinite(n) ? n : undefined
    }
    return undefined
  }

  try {
    if (mode === 'public') {
      switch (name) {
        case 'get_clinic_schedule':
          return await getClinicScheduleInfo()
        case 'list_available_slots': {
          const reason = str('reason')
          const result = await listAvailableSlots({
            date: str('date') || '',
            durationMinutes:
              num('durationMinutes') ?? (reason ? guessDurationMinutes(reason) : undefined),
            reason,
          })
          // BUG-04: Guardar slots ofrecidos (whitelist de sesión) con durationMinutes
          if (result.ok && ctx.sessionId) {
            const { saveOfferedSlots } = await import('@/lib/agent-session-bind')
            await saveOfferedSlots(
              ctx.sessionId,
              result.slots.map((s) => ({
                date: result.date,
                startTime: s.startTime,
                endTime: s.endTime,
                durationMinutes: result.durationMinutes, // BUG-09: necesario para SCHEDULE_CHANGED
              })),
            )
          }
          return result
        }
        case 'find_or_create_patient': {
          // BUG-11: Si la sesión web ya tiene un phone bindeado, usarlo (no el del modelo)
          let findPhone = ctx.contactPhone ? undefined : str('phone')
          if (!ctx.contactPhone && ctx.sessionId) {
            const boundPhone = await getBoundPhone(ctx.sessionId)
            if (boundPhone) findPhone = boundPhone
          }
          // RA-02: solo lookup; el alta ocurre en book_appointment confirmado
          const result = await findOrCreatePatient(
            {
              fullName: str('fullName'),
              firstName: str('firstName'),
              lastName: str('lastName'),
              phone: findPhone,
              reason: str('reason'),
              contactPhone: ctx.contactPhone || undefined,
            },
            { allowCreate: false },
          )
          if (!result.ok) return result

          const phoneForBind =
            result.patient?.phone ||
            ('phone' in result ? result.phone : null) ||
            findPhone ||
            ctx.contactPhone

          if (!ctx.contactPhone && ctx.sessionId && phoneForBind) {
            await bindSessionPhone({
              sessionId: ctx.sessionId,
              phone: phoneForBind,
              channel: ctx.channel || 'web',
              patientId: result.patient?.id ?? null,
            })
          }

          if (!result.patient) {
            return {
              ok: true,
              created: false,
              found: false,
              pendingCreate: true,
              phone: phoneForBind,
              firstName: 'firstName' in result ? result.firstName : undefined,
              lastName: 'lastName' in result ? result.lastName : undefined,
              instruction:
                result.instruction ||
                'Paciente no existe aún; se creará al confirmar el turno con book_appointment.',
            }
          }

          try {
            const { linkOrphanMediaToPatient } = await import('@/lib/patient-media')
            await linkOrphanMediaToPatient(result.patient.id, result.patient.phone)
          } catch (err) {
            console.error('[agent-tools] linkOrphanMediaToPatient failed', err)
          }

          return {
            ok: true,
            created: false,
            found: true,
            patient: {
              id: result.patient.id,
              firstName: result.patient.firstName,
              lastName: result.patient.lastName,
              phone: result.patient.phone,
            },
          }
        }
        case 'book_appointment': {
          const date = str('date') || ''
          const startTime = str('startTime') || ''
          const mode = str('mode') as 'new' | 'reschedule' | 'additional' | undefined

          // BUG-11: Si la sesión web ya tiene un phone bindeado, usarlo (no el del modelo)
          let modelPhone: string | undefined = ctx.contactPhone ? undefined : str('phone')
          if (!ctx.contactPhone && ctx.sessionId) {
            const boundPhone = await getBoundPhone(ctx.sessionId)
            if (boundPhone) modelPhone = boundPhone
          }

          const last = (ctx.lastUserText || '').toLowerCase()
          const userConfirmed =
            /\b(dale|ok|okay|s[ií]|confirmo|confirmado|ese|esa|perfecto|va|de una|agendalo|agend[aá]|quiero ese|me sirve|est[aá] bien|tom[aá]lo|lo tomo|anotame|anot[aá]|me quedo)\b/.test(
              last,
            ) ||
            mode === 'reschedule' ||
            mode === 'additional' ||
            typeof args.replaceExisting === 'boolean'

          if (ctx.sessionId && date && startTime) {
            const {
              getSessionBookingState,
              saveProposedSlot,
              slotKey,
            } = await import('@/lib/agent-session-bind')
            const state = await getSessionBookingState(ctx.sessionId)
            const key = slotKey({ date, startTime })

            // BUG-04/09: Si se consultaron slots y este no está en la lista → NEED_CONFIRM
            if (state.offeredSlots.length > 0) {
              const wasOffered = state.offeredSlots.some((s) => slotKey(s) === key)
              if (!wasOffered) {
                return {
                  ok: false as const,
                  code: 'NEED_CONFIRM' as const,
                  error:
                    'Ese horario no estaba en la lista de disponibles de esta sesión. Llamá list_available_slots para ver los huecos reales y ofrecé uno de esos al paciente.',
                  nextStep:
                    `Llamá list_available_slots(date="${date}", durationMinutes=...) → proponé un slot → esperá OK → recién entonces book_appointment.`,
                }
              }

              // BUG-09/SCHEDULE_CHANGED: verificar que la duración no exceda el slot ofrecido
              const offeredSlot = state.offeredSlots.find((s) => slotKey(s) === key)
              if (offeredSlot?.endTime) {
                const duration = Math.max(
                  15,
                  num('durationMinutes') ?? guessDurationMinutes(str('reason') ?? str('notes') ?? ''),
                )
                const rawEndTime = str('endTime')
                const reqEndTime =
                  rawEndTime && /^\d{2}:\d{2}$/.test(rawEndTime)
                    ? rawEndTime
                    : minutesToTime(parseTimeToMinutes(startTime) + duration)
                if (reqEndTime > offeredSlot.endTime) {
                  return {
                    ok: false as const,
                    code: 'SCHEDULE_CHANGED' as const,
                    error: `La duración solicitada (${duration} min, fin ${reqEndTime}) supera el slot ofrecido al paciente (${startTime}–${offeredSlot.endTime}). Llamá list_available_slots(date="${date}", durationMinutes=${duration}) para buscar huecos con la duración correcta y confirmá con el paciente.`,
                    proposedSlot: {
                      startTime,
                      endTime: offeredSlot.endTime,
                      durationMinutes: offeredSlot.durationMinutes,
                    },
                    requestedEndTime: reqEndTime,
                    requestedDurationMinutes: duration,
                  }
                }
              }
            }

            // BUG-09: Propuesta sin confirmar → guardar y pedir OK
            const proposedKey = state.proposedSlot ? slotKey(state.proposedSlot) : null
            if (!userConfirmed && proposedKey !== key) {
              await saveProposedSlot(ctx.sessionId, {
                date,
                startTime,
                endTime: str('endTime'),
              })
              return {
                ok: false as const,
                code: 'NEED_CONFIRM' as const,
                proposed: { date, startTime },
                error:
                  'Proponé este horario al paciente y esperá su OK explícito antes de llamar book_appointment.',
                nextStep:
                  'Decile al paciente: "¿Te viene bien el [fecha] a las [hora]?" y esperá respuesta.',
              }
            }
            if (!userConfirmed && !proposedKey) {
              await saveProposedSlot(ctx.sessionId, {
                date,
                startTime,
                endTime: str('endTime'),
              })
              return {
                ok: false as const,
                code: 'NEED_CONFIRM' as const,
                proposed: { date, startTime },
                error:
                  'Proponé este horario al paciente y esperá su OK explícito antes de llamar book_appointment.',
                nextStep:
                  'Decile al paciente: "¿Te viene bien el [fecha] a las [hora]?" y esperá respuesta.',
              }
            }
          }

          const result = await bookAppointment({
            date,
            startTime,
            endTime: str('endTime'),
            durationMinutes: num('durationMinutes'),
            reason: str('reason'),
            notes: str('notes'),
            // patientId solo si no hay WA (en WA se resuelve por teléfono del chat).
            patientId: ctx.contactPhone ? undefined : num('patientId'),
            fullName: str('fullName'),
            firstName: str('firstName'),
            lastName: str('lastName'),
            phone: modelPhone,
            contactPhone: ctx.contactPhone || undefined,
            appointmentId: num('appointmentId'),
            mode,
            replaceExisting: typeof args.replaceExisting === 'boolean' ? args.replaceExisting : undefined,
            allowAdditional: typeof args.allowAdditional === 'boolean' ? args.allowAdditional : undefined,
            lastUserText: ctx.lastUserText || undefined,
          })
          // Limpiar proposedSlot tras book exitoso
          if (
            result &&
            typeof result === 'object' &&
            'ok' in result &&
            result.ok === true &&
            ctx.sessionId
          ) {
            const { saveProposedSlot } = await import('@/lib/agent-session-bind')
            await saveProposedSlot(ctx.sessionId, null)
          }
          // BUG-11: Bindear phone solo si no hay bind previo
          if (
            result &&
            typeof result === 'object' &&
            'ok' in result &&
            result.ok === true &&
            !ctx.contactPhone &&
            ctx.sessionId
          ) {
            await bindSessionPhone({
              sessionId: ctx.sessionId,
              phone: modelPhone,
              channel: ctx.channel || 'web',
              patientId:
                'patientId' in result && typeof result.patientId === 'number'
                  ? result.patientId
                  : null,
            })
          }
          return result
        }
        case 'list_my_appointments': {
          const trusted = await resolveTrustedPhone({
            contactPhone: ctx.contactPhone,
            sessionId: ctx.sessionId,
          })
          if (!trusted) return FORBIDDEN_NO_TRUSTED_PHONE
          // Nunca usar phone del modelo en público.
          return await listAppointmentsForPhone(trusted)
        }
        case 'cancel_appointment': {
          const id = num('appointmentId')
          if (!id) return { ok: false, error: 'Falta appointmentId' }
          const trusted = await resolveTrustedPhone({
            contactPhone: ctx.contactPhone,
            sessionId: ctx.sessionId,
          })
          if (!trusted) return FORBIDDEN_NO_TRUSTED_PHONE
          return await cancelAppointmentForPhone(id, trusted, {
            sessionId: ctx.sessionId,
            channel: ctx.channel || (ctx.contactPhone ? 'whatsapp' : 'web'),
            sessionPhone: trusted,
          })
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
