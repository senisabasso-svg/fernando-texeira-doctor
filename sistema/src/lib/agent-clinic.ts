import { AppointmentStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  getSettings,
  isWorkDay,
  parseTimeToMinutes,
  minutesToTime,
  resolveDayHours,
} from '@/lib/settings'
import {
  CLINIC_TZ,
  clinicClockContext,
  clinicDateInput,
  clinicDayBounds,
  combineClinicDateTime,
  formatClinic,
  formatClinicEs,
  nowInClinic,
} from '@/lib/tz'
import { phoneSearchVariants, normalizeUyPhone, phonesMatch } from '@/lib/phone'
import { getPatientBalances, patientFullName } from '@/lib/patients'

async function defaultDoctorId() {
  const doctor = await prisma.user.findFirst({
    where: { role: 'DOCTOR', isActive: true, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true },
  })
  if (!doctor) throw new Error('No hay doctor activo configurado en el sistema.')
  return doctor
}

async function systemActorId() {
  const admin = await prisma.user.findFirst({
    where: { role: 'ADMIN', isActive: true, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  })
  if (admin) return admin.id
  const doctor = await defaultDoctorId()
  return doctor.id
}

export function guessDurationMinutes(reason?: string | null): number {
  const r = (reason ?? '').toLowerCase()
  if (/evaluaci[oó]n|consulta\s*inicial|primera\s*vez/.test(r)) return 15
  if (/ortodoncia|brackets|alambre/.test(r)) return 30
  if (/limpieza|sarro|profilaxis/.test(r)) return 15
  if (/blanqueamiento/.test(r)) return 60
  if (/implante/.test(r)) return 60
  if (/extracci[oó]n|cirug/.test(r)) return 30
  if (/resina|obturaci|caries/.test(r)) return 30
  return 30
}

/** Asigna categoría de agenda según el motivo (BUG-27). */
async function resolveCategoryIdForReason(reason?: string | null): Promise<number | null> {
  const r = (reason ?? '').toLowerCase()
  const candidates: string[] = []
  if (/evaluaci|entrevista|primera\s*vez|1[ªa]\s*vez/.test(r)) {
    candidates.push('Entrevista', 'entrevista', 'Primera vez', '1ª vez')
  } else if (
    (/orto|ortodoncia|bracket/.test(r) && /profilaxis|limpieza|sarro/.test(r)) ||
    /orto\s*\+\s*profilaxis|control\s+orto/.test(r)
  ) {
    candidates.push(
      'Orto + Profilaxis',
      'Ortodoncia y profilaxis',
      'Control ortodoncia y profilaxis',
    )
  } else if (/ortodoncia|bracket/.test(r)) {
    candidates.push('Ortodoncia')
  } else if (/cirug|extracci/.test(r)) {
    candidates.push('CIRUGÍA', 'Cirugía', 'Extracción')
  } else if (/profilaxis|limpieza|sarro/.test(r)) {
    candidates.push('Profilaxis')
  } else if (/urgenc|dolor/.test(r)) {
    candidates.push('Importante')
  }
  if (!candidates.length) candidates.push('Entrevista', 'entrevista', 'Primera vez')

  const cats = await prisma.appointmentCategory.findMany({
    where: { isActive: true, name: { in: candidates } },
    select: { id: true, name: true },
  })
  for (const name of candidates) {
    const hit = cats.find((c) => c.name === name)
    if (hit) return hit.id
  }
  // Fallback normalizado
  const all = await prisma.appointmentCategory.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
  })
  const { normalizeKey } = await import('@/lib/normalize-text')
  for (const name of candidates) {
    const hit = all.find((c) => normalizeKey(c.name) === normalizeKey(name))
    if (hit) return hit.id
  }
  return null
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: 'Paciente', lastName: 'WhatsApp' }
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '—' }
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') }
}

const PLACEHOLDER_FIRST = new Set(['paciente', 'whatsapp', 'usuario', 'desconocido', 'n/a', 'na'])
const PLACEHOLDER_LAST = new Set(['whatsapp', '—', '-', 'n/a', 'na', 'desconocido', 'sin apellido'])

export function isPlaceholderPatientName(firstName: string, lastName: string) {
  const f = firstName.trim().toLowerCase()
  const l = lastName.trim().toLowerCase()
  if (!f || PLACEHOLDER_FIRST.has(f)) return true
  if (!l || PLACEHOLDER_LAST.has(l)) return true
  return false
}

function resolveProvidedName(input: {
  fullName?: string
  firstName?: string
  lastName?: string
}): { firstName: string; lastName: string } | null {
  if (input.firstName?.trim()) {
    const names = {
      firstName: input.firstName.trim(),
      lastName: (input.lastName ?? '').trim() || '—',
    }
    if (isPlaceholderPatientName(names.firstName, names.lastName)) return null
    return names
  }
  if (input.fullName?.trim()) {
    const names = splitName(input.fullName)
    if (isPlaceholderPatientName(names.firstName, names.lastName)) return null
    return names
  }
  return null
}

/**
 * Pacientes cuyo phone / phoneLandline normaliza igual al buscado.
 * No busca en notes. Candidatos vía contains; match final por igualdad de dígitos.
 */
export async function findPatientsByPhone(phone: string) {
  const target = normalizeUyPhone(phone)
  const variants = phoneSearchVariants(target)
  if (!target || !variants.length) return []

  const or: Prisma.PatientWhereInput[] = []
  for (const v of variants) {
    or.push({ phone: { contains: v } }, { phoneLandline: { contains: v } })
  }

  const rows = await prisma.patient.findMany({
    where: { deletedAt: null, OR: or },
    take: 40,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      phoneLandline: true,
      documentId: true,
      doctorId: true,
    },
  })

  const matched = rows.filter(
    (r) => phonesMatch(r.phone, target) || phonesMatch(r.phoneLandline, target),
  )
  const seen = new Set<number>()
  return matched.filter((r) => {
    if (seen.has(r.id)) return false
    seen.add(r.id)
    return true
  })
}

export async function searchPatientsForAgent(q: string, take = 10) {
  const term = q.trim()
  if (!term) return []
  const phoneHits = await findPatientsByPhone(term)
  if (phoneHits.length) return phoneHits

  const or: Prisma.PatientWhereInput[] = [
    { firstName: { contains: term, mode: 'insensitive' } },
    { lastName: { contains: term, mode: 'insensitive' } },
    { documentId: { contains: term, mode: 'insensitive' } },
  ]
  const parts = term.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    or.push({
      AND: [
        { firstName: { contains: parts[0]!, mode: 'insensitive' } },
        { lastName: { contains: parts.slice(1).join(' '), mode: 'insensitive' } },
      ],
    })
  }

  return prisma.patient.findMany({
    where: { deletedAt: null, OR: or },
    take,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      documentId: true,
      doctorId: true,
    },
  })
}

export async function findOrCreatePatient(
  input: {
    fullName?: string
    firstName?: string
    lastName?: string
    phone?: string
    reason?: string
    contactPhone?: string
  },
  opts?: { allowCreate?: boolean },
) {
  const allowCreate = opts?.allowCreate !== false
  const phone = normalizeUyPhone(input.phone || input.contactPhone)
  if (!phone) {
    return {
      ok: false as const,
      code: 'NEED_PHONE' as const,
      error:
        'Falta teléfono. En WhatsApp usá el del chat; en web pedí un celular uruguayo antes de crear o agendar.',
    }
  }

  const providedName = resolveProvidedName(input)

  const existing = await findPatientsByPhone(phone)
  if (existing.length > 1) {
    return {
      ok: false as const,
      code: 'AMBIGUOUS_PHONE' as const,
      error:
        'Hay más de una ficha con este mismo teléfono. No se agenda ni crea otra: pedí al staff que unifique fichas o eligió cuál usar en el panel.',
      matches: existing.map((p) => ({
        id: p.id,
        name: patientFullName(p),
        phone: p.phone,
      })),
    }
  }
  if (existing[0]) {
    const updates: Prisma.PatientUpdateInput = {}
    const needsName = isPlaceholderPatientName(existing[0].firstName, existing[0].lastName)
    if (needsName) {
      if (!providedName) {
        return {
          ok: false as const,
          code: 'NEED_NAME' as const,
          error:
            'Este teléfono ya está en el sistema pero sin nombre real. Pedí nombre y apellido antes de continuar.',
          patientId: existing[0].id,
        }
      }
      updates.firstName = providedName.firstName
      updates.lastName = providedName.lastName
    }
    if (input.reason?.trim()) updates.consultReason = input.reason.trim()
    if (Object.keys(updates).length) {
      await prisma.patient.update({ where: { id: existing[0].id }, data: updates })
    }
    return {
      ok: true as const,
      created: false,
      patient: await prisma.patient.findUniqueOrThrow({ where: { id: existing[0].id } }),
    }
  }

  if (!providedName) {
    return {
      ok: false as const,
      code: 'NEED_NAME' as const,
      error:
        'Antes de crear el paciente o agendar, pedí nombre y apellido. No uses placeholders como “Paciente WhatsApp”.',
    }
  }

  // RA-02: no crear ficha al solo consultar / proponer; recién al confirmar book.
  if (!allowCreate) {
    return {
      ok: true as const,
      created: false,
      patient: null,
      phone,
      pendingCreate: true as const,
      firstName: providedName.firstName,
      lastName: providedName.lastName,
      instruction:
        'Paciente aún no existe. No digas que ya está dado de alta. Continuá ofreciendo horarios; book_appointment creará la ficha al confirmar.',
    }
  }

  const doctor = await defaultDoctorId()
  const actorId = await systemActorId()

  const patient = await prisma.patient.create({
    data: {
      firstName: providedName.firstName,
      lastName: providedName.lastName,
      phone,
      doctorId: doctor.id,
      consultReason: input.reason?.trim() || null,
      referralSource: 'WhatsApp / Agente IA',
      notes: `Tel. origen agente: ${phone}`,
      createdById: actorId,
      updatedById: actorId,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'CREATE',
      entity: 'Patient',
      entityId: String(patient.id),
      changes: { source: 'agent', phone, name: patientFullName(patient) },
    },
  })

  return { ok: true as const, created: true, patient }
}

async function hasOverlap(doctorId: string, startsAt: Date, endsAt: Date, excludeId?: number) {
  return prisma.appointment.findFirst({
    where: {
      doctorId,
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    include: { patient: { select: { firstName: true, lastName: true } } },
  })
}

export async function listAvailableSlots(input: {
  date: string
  durationMinutes?: number
  /** Motivo: alinea duración con book_appointment (BUG-20). */
  reason?: string
  doctorId?: string
}) {
  const settings = await getSettings()
  const doctor = input.doctorId
    ? { id: input.doctorId }
    : await defaultDoctorId()
  const guessed = input.reason?.trim() ? guessDurationMinutes(input.reason) : null
  const duration = Math.max(
    15,
    input.durationMinutes ?? guessed ?? settings.defaultSlotMinutes,
  )
  const dayStart = combineClinicDateTime(input.date, '12:00')
  if (!isWorkDay(settings.workDays, dayStart)) {
    return {
      ok: false as const,
      date: input.date,
      reason: 'Ese día no es laborable según la configuración del consultorio.',
      slots: [] as Array<{ startTime: string; endTime: string }>,
    }
  }

  const dayHours = resolveDayHours(settings, dayStart)
  if (!dayHours) {
    return {
      ok: false as const,
      code: 'OUT_OF_HOURS' as const,
      date: input.date,
      reason: 'Ese día el consultorio no atiende según el horario configurado.',
      slots: [] as Array<{ startTime: string; endTime: string }>,
    }
  }
  const workStart = parseTimeToMinutes(dayHours.start)
  const workEnd = parseTimeToMinutes(dayHours.end)
  const clock = clinicClockContext()
  const nowMinutes =
    input.date === clock.todayIso ? parseTimeToMinutes(clock.timeNow) : -1
  const slots: Array<{ startTime: string; endTime: string }> = []

  for (let m = workStart; m + duration <= workEnd; m += 15) {
    if (nowMinutes >= 0 && m <= nowMinutes) continue // no ofrecer horarios ya pasados hoy
    const startTime = minutesToTime(m)
    const endTime = minutesToTime(m + duration)
    const startsAt = combineClinicDateTime(input.date, startTime)
    const endsAt = combineClinicDateTime(input.date, endTime)
    const clash = await hasOverlap(doctor.id, startsAt, endsAt)
    if (!clash) slots.push({ startTime, endTime })
  }

  return {
    ok: true as const,
    date: input.date,
    dateLabel: formatClinicEs(combineClinicDateTime(input.date, '12:00'), "EEEE d 'de' MMMM 'de' yyyy"),
    doctorId: doctor.id,
    durationMinutes: duration,
    workHours: `${dayHours.start}–${dayHours.end}`,
    slots: slots.slice(0, 24),
  }
}

function serializeUpcoming(a: {
  id: number
  startsAt: Date
  endsAt: Date
  status: AppointmentStatus
  title: string | null
}) {
  return {
    id: a.id,
    date: formatClinic(a.startsAt, 'yyyy-MM-dd'),
    startTime: formatClinic(a.startsAt, 'HH:mm'),
    endTime: formatClinic(a.endsAt, 'HH:mm'),
    status: a.status,
    title: a.title,
    whenLabel: `${formatClinicEs(a.startsAt, "EEEE d 'de' MMMM 'de' yyyy")} a las ${formatClinic(a.startsAt, 'HH:mm')} hs`,
  }
}

async function listUpcomingForPatientIds(patientIds: number[]) {
  if (!patientIds.length) return []
  return prisma.appointment.findMany({
    where: {
      patientId: { in: patientIds },
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { gte: new Date(Date.now() - 60_000) },
    },
    orderBy: { startsAt: 'asc' },
    take: 20,
  })
}

function normalizeUserMsg(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

/** Confirmación explícita de CAMBIAR el turno (no alcanza un “sí” suelto de la propuesta inicial). */
export function userConfirmsReschedule(text: string): boolean {
  const t = normalizeUserMsg(text)
  if (!t.trim()) return false
  if (/\b(cambia(me|lo|r)?|cambia|pasame|pasalo|reagend|mov(e|eme|elo)|reemplaz)/.test(t)) return true
  if (
    /\b(mejor|en su lugar|en vez)\b/.test(t) &&
    /\b(ese|esa|el|la|martes|lunes|miercoles|jueves|viernes|sabado|domingo|\d{1,2}:\d{2}|\d{1,2})\b/.test(t)
  ) {
    return true
  }
  if (
    /\b(si|dale|ok|okay|va|perfecto|bien)\b/.test(t) &&
    /\b(cambia|pasame|nuevo|otra fecha|otro dia|ese horario|ese dia)\b/.test(t)
  ) {
    return true
  }
  return false
}

/** Confirmación explícita de SUMAR otro turno (quedar con ambos). */
export function userConfirmsAdditional(text: string): boolean {
  const t = normalizeUserMsg(text)
  // Incluye sumalo/sumarlo: sum(a|ar|ame) NO matcheaba "sumalo" (word-boundary tras "a").
  return /\b(ambos|los dos|los 2|suma(?:rlo|rme|r|me|lo|mos|le)?|agrega(?:rme|r|me|lo)?|quiero (los )?dos|otro turno mas|ademas)\b/.test(
    t,
  )
}

/**
 * Política agente: 1 turno futuro por paciente por defecto.
 * - mode=reschedule → cancela SOLO appointmentId (o el único futuro) y crea el nuevo, en transacción
 * - mode=additional → permite un turno extra si el paciente lo confirmó
 * - sin flags + ya tiene futuros → NO crea; pide decisión (sin auto-llamar en el mismo loop)
 */
export async function bookAppointment(input: {
  date: string
  startTime: string
  endTime?: string
  durationMinutes?: number
  reason?: string
  notes?: string
  patientId?: number
  fullName?: string
  firstName?: string
  lastName?: string
  phone?: string
  contactPhone?: string
  /** new = alta; reschedule = cambiar (cancela uno); additional = sumar otro */
  mode?: 'new' | 'reschedule' | 'additional'
  replaceExisting?: boolean
  allowAdditional?: boolean
  /** Turno a cancelar en reschedule (obligatorio si hay más de uno). */
  appointmentId?: number
  /** Último mensaje del paciente (gate de confirmación). */
  lastUserText?: string
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.startTime)) {
    return { ok: false as const, error: 'Fecha u hora inválida. Usá YYYY-MM-DD y HH:mm.' }
  }

  const phone = normalizeUyPhone(input.contactPhone || input.phone)
  if (!phone) {
    return {
      ok: false as const,
      code: 'NEED_PHONE' as const,
      error:
        'No se puede agendar sin teléfono. En WhatsApp usá el del chat; en web pedí el celular primero.',
    }
  }

  let patientId: number | undefined
  if (input.patientId) {
    const candidate = await prisma.patient.findFirst({
      where: { id: input.patientId, deletedAt: null },
      select: { id: true, phone: true, firstName: true, lastName: true },
    })
    if (!candidate) return { ok: false as const, error: 'Paciente no encontrado.' }
    const candidatePhone = normalizeUyPhone(candidate.phone)
    // Solo aceptar patientId si pertenece al mismo teléfono del chat / dictado.
    if (candidatePhone && candidatePhone === phone) {
      patientId = candidate.id
      const providedName = resolveProvidedName(input)
      if (isPlaceholderPatientName(candidate.firstName, candidate.lastName)) {
        if (!providedName) {
          return {
            ok: false as const,
            code: 'NEED_NAME' as const,
            error:
              'El paciente existe pero sin nombre real. Pedí nombre y apellido antes de agendar.',
            patientId: candidate.id,
          }
        }
        await prisma.patient.update({
          where: { id: candidate.id },
          data: { firstName: providedName.firstName, lastName: providedName.lastName },
        })
      }
    }
  }

  // RA-02: resolver ficha existente sin crear todavía
  if (!patientId) {
    const relatedEarly = await findPatientsByPhone(phone)
    if (relatedEarly.length === 1) {
      patientId = relatedEarly[0]!.id
    } else if (relatedEarly.length > 1) {
      return {
        ok: false as const,
        code: 'AMBIGUOUS_PHONE' as const,
        error:
          'Hay más de una ficha con este mismo teléfono. Pedí al staff que unifique fichas.',
        matches: relatedEarly.map((p) => ({
          id: p.id,
          name: patientFullName(p),
          phone: p.phone,
        })),
      }
    } else if (!resolveProvidedName(input)) {
      return {
        ok: false as const,
        code: 'NEED_NAME' as const,
        error:
          'Antes de agendar, pedí nombre y apellido. No uses placeholders como “Paciente WhatsApp”.',
      }
    }
  }

  const related = await findPatientsByPhone(phone)
  const patientIds = Array.from(
    new Set([...(patientId ? [patientId] : []), ...related.map((p) => p.id)]),
  )

  const mode = input.mode ?? 'new'
  const replaceExisting = Boolean(input.replaceExisting) || mode === 'reschedule'
  const allowAdditional = Boolean(input.allowAdditional) || mode === 'additional'
  const lastUserText = input.lastUserText?.trim() || ''

  const upcoming = await listUpcomingForPatientIds(patientIds)
  const exactSame = upcoming.find(
    (a) =>
      formatClinic(a.startsAt, 'yyyy-MM-dd') === input.date &&
      formatClinic(a.startsAt, 'HH:mm') === input.startTime,
  )
  if (exactSame) {
    const existingPatient = patientId
      ? await prisma.patient.findUniqueOrThrow({ where: { id: patientId } })
      : null
    return {
      ok: true as const,
      alreadyExists: true,
      appointmentId: exactSame.id,
      patientId: patientId!,
      patientName: existingPatient ? patientFullName(existingPatient) : 'Paciente',
      date: input.date,
      startTime: input.startTime,
      endTime: formatClinic(exactSame.endsAt, 'HH:mm'),
      status: exactSame.status,
      whenLabel: serializeUpcoming(exactSame).whenLabel,
      dateIso: input.date,
      weekday: formatClinicEs(exactSame.startsAt, 'EEEE'),
      address: (await getSettings()).address || 'Uruguay 1580, Salto',
      cancelledIds: [] as number[],
      instruction:
        'Ese turno ya existía. Confirmá al paciente con whenLabel; no crees otro.',
    }
  }

  if (upcoming.length && !replaceExisting && !allowAdditional) {
    return {
      ok: false as const,
      code: 'HAS_EXISTING',
      needsDecision: true,
      error:
        'Este paciente ya tiene turno(s) futuro(s). No se creó otro. Respondé al paciente y ESPERÁ su próximo mensaje.',
      existing: upcoming.map(serializeUpcoming),
      askPatient:
        'Ya tenés turno(s) anotado(s). ¿Querés que te lo cambie a la nueva fecha (se cancela el anterior) o preferís quedar con ambos?',
      nextStep:
        'Mostrá existing/askPatient al paciente. NO vuelvas a llamar book_appointment en este mismo turno de tools. En el PRÓXIMO mensaje: si dice cambiar → mode=reschedule + appointmentId; si quiere ambos → mode=additional.',
    }
  }

  // Gate: no mutar reschedule/additional sin confirmación en el último mensaje del usuario.
  if (replaceExisting && !userConfirmsReschedule(lastUserText)) {
    return {
      ok: false as const,
      code: 'NEED_CONFIRM' as const,
      needsDecision: true,
      error:
        'Falta confirmación explícita del paciente para CAMBIAR el turno. No se canceló ni creó nada.',
      existing: upcoming.map(serializeUpcoming),
      askPatient:
        'Para cambiarlo necesito que me confirmes, por ejemplo: “cambialo” o “pasame a ese horario”.',
      nextStep: 'Respondé al paciente y esperá el próximo mensaje. No reintentes reschedule ahora.',
    }
  }
  if (allowAdditional && !replaceExisting && !userConfirmsAdditional(lastUserText)) {
    return {
      ok: false as const,
      code: 'NEED_CONFIRM' as const,
      needsDecision: true,
      error:
        'Falta confirmación explícita para SUMAR otro turno. No se creó nada.',
      existing: upcoming.map(serializeUpcoming),
      askPatient: '¿Querés quedar con ambos turnos? Decime “los dos” o “sumalo”.',
      nextStep: 'Respondé al paciente y esperá el próximo mensaje.',
    }
  }

  let cancelTargetId: number | null = null
  if (replaceExisting) {
    if (input.appointmentId) {
      const owned = upcoming.find((a) => a.id === input.appointmentId)
      if (!owned) {
        return {
          ok: false as const,
          code: 'BAD_APPOINTMENT',
          error:
            'appointmentId no es un turno futuro de este paciente. Usá un id de existing.',
          existing: upcoming.map(serializeUpcoming),
        }
      }
      cancelTargetId = owned.id
    } else if (upcoming.length === 1) {
      cancelTargetId = upcoming[0]!.id
    } else if (upcoming.length > 1) {
      return {
        ok: false as const,
        code: 'WHICH_APPOINTMENT',
        needsDecision: true,
        error:
          'Hay varios turnos futuros. Pedí cuál cambiar y volvé con appointmentId + mode=reschedule.',
        existing: upcoming.map(serializeUpcoming),
        askPatient: 'Tenés más de un turno. ¿Cuál querés cambiar?',
      }
    }
  }

  const doctor = await defaultDoctorId()
  const settings = await getSettings()
  const duration = Math.max(
    15,
    input.durationMinutes ?? guessDurationMinutes(input.reason || input.notes),
  )
  const endTime =
    input.endTime && /^\d{2}:\d{2}$/.test(input.endTime)
      ? input.endTime
      : minutesToTime(parseTimeToMinutes(input.startTime) + duration)

  const startsAt = combineClinicDateTime(input.date, input.startTime)
  const endsAt = combineClinicDateTime(input.date, endTime)
  if (endsAt <= startsAt) {
    return { ok: false as const, error: 'La hora de fin debe ser posterior al inicio.' }
  }

  if (startsAt.getTime() < Date.now() - 60_000) {
    return {
      ok: false as const,
      code: 'PAST' as const,
      error: 'No se puede agendar en un horario que ya pasó. Pedí un hueco futuro con list_available_slots.',
    }
  }

  if (!isWorkDay(settings.workDays, startsAt)) {
    return { ok: false as const, error: 'Ese día no es laborable en el consultorio.' }
  }

  const startM = parseTimeToMinutes(input.startTime)
  const endM = parseTimeToMinutes(endTime)
  const dayHours = resolveDayHours(settings, startsAt)
  if (!dayHours) {
    return {
      ok: false as const,
      code: 'OUT_OF_HOURS' as const,
      error: 'Ese día el consultorio no atiende según el horario configurado.',
    }
  }
  const workStart = parseTimeToMinutes(dayHours.start)
  const workEnd = parseTimeToMinutes(dayHours.end)
  if (startM < workStart || endM > workEnd) {
    return {
      ok: false as const,
      code: 'OUT_OF_HOURS' as const,
      error: `Horario fuera de atención (${dayHours.start}–${dayHours.end}).`,
    }
  }

  // RA-02: alta de ficha solo tras pasar todas las validaciones de agenda
  if (!patientId) {
    const created = await findOrCreatePatient(
      {
        fullName: input.fullName,
        firstName: input.firstName,
        lastName: input.lastName,
        phone,
        contactPhone: phone,
        reason: input.reason,
      },
      { allowCreate: true },
    )
    if (!created.ok || !created.patient) return created
    patientId = created.patient.id
    try {
      const { linkOrphanMediaToPatient } = await import('@/lib/patient-media')
      await linkOrphanMediaToPatient(patientId, phone)
    } catch (err) {
      console.error('[bookAppointment] linkOrphanMediaToPatient failed', err)
    }
  }

  const patient = await prisma.patient.findUniqueOrThrow({ where: { id: patientId } })
  if (isPlaceholderPatientName(patient.firstName, patient.lastName)) {
    return {
      ok: false as const,
      code: 'NEED_NAME' as const,
      error: 'No se agenda con nombre placeholder. Pedí nombre y apellido al paciente.',
      patientId,
    }
  }

  const actorId = await systemActorId()
  const noteParts = [
    input.reason?.trim(),
    input.notes?.trim(),
    replaceExisting ? 'Reagendado por agente IA' : 'Agendado por agente IA',
  ].filter(Boolean)

  const categoryId = await resolveCategoryIdForReason(input.reason || input.notes)
  const doctorId = patient.doctorId || doctor.id
  const { withDoctorScheduleLock, findOverlapInTx } = await import('@/lib/appointment-lock')

  const locked = await withDoctorScheduleLock(doctorId, async (tx) => {
    let cancelledIds: number[] = []
    if (cancelTargetId) {
      await tx.appointment.update({
        where: { id: cancelTargetId },
        data: { status: 'CANCELLED', updatedById: actorId },
      })
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'UPDATE',
          entity: 'Appointment',
          entityId: String(cancelTargetId),
          changes: {
            source: 'agent',
            status: 'CANCELLED',
            reason: 'Reemplazado por reagendado del agente',
          },
        },
      })
      cancelledIds = [cancelTargetId]
    }

    // Re-check overlap DENTRO del lock (evita carrera admin↔WA).
    const clash = await findOverlapInTx(tx, doctorId, startsAt, endsAt)
    if (clash) {
      return { ok: false as const, clash }
    }

    const row = await tx.appointment.create({
      data: {
        patientId,
        doctorId,
        categoryId: categoryId ?? undefined,
        startsAt,
        endsAt,
        status: 'SCHEDULED',
        title: input.reason?.trim() || null,
        notes: noteParts.join(' · '),
        createdById: actorId,
        updatedById: actorId,
      },
    })

    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: 'CREATE',
        entity: 'Appointment',
        entityId: String(row.id),
        changes: {
          source: 'agent',
          patientId,
          startsAt,
          endsAt,
          reason: input.reason ?? null,
          replaceExisting,
          cancelledIds,
        },
      },
    })

    return { ok: true as const, row, cancelledIds }
  })

  if (!locked.ok) {
    const alt = await listAvailableSlots({
      date: input.date,
      durationMinutes: duration,
      doctorId: doctor.id,
    })
    return {
      ok: false as const,
      code: 'SLOT_TAKEN' as const,
      error: 'Ese horario ya está ocupado.',
      conflict: `${patientFullName(locked.clash.patient)} ${formatClinic(locked.clash.startsAt, 'HH:mm')}–${formatClinic(locked.clash.endsAt, 'HH:mm')}`,
      availableSameDay: alt.slots.slice(0, 6),
    }
  }

  const created = locked.row
  const cancelledIds = locked.cancelledIds

  try {
    await prisma.patientMedia.updateMany({
      where: {
        patientId,
        appointmentId: null,
        createdAt: { gte: new Date(Date.now() - 48 * 60 * 60 * 1000) },
      },
      data: { appointmentId: created.id },
    })
  } catch (err) {
    console.error('[bookAppointment] attach recent media failed', err)
  }

  return {
    ok: true as const,
    alreadyExists: false,
    appointmentId: created.id,
    patientId,
    patientName: patientFullName(patient),
    date: input.date,
    startTime: input.startTime,
    endTime,
    status: created.status,
    whenLabel: `${formatClinicEs(startsAt, "EEEE d 'de' MMMM 'de' yyyy")} a las ${formatClinic(startsAt, 'HH:mm')} hs`,
    dateIso: input.date,
    weekday: formatClinicEs(startsAt, 'EEEE'),
    address: settings.address || 'Uruguay 1580, Salto',
    cancelledIds,
    instruction: replaceExisting
      ? 'Turno cambiado. Decile al paciente el whenLabel nuevo y que el anterior (cancelledIds) quedó cancelado.'
      : 'Al confirmar al paciente, copiá whenLabel tal cual. No cambies el nombre del día.',
  }
}

export async function listAppointmentsForPhone(phone: string) {
  const patients = await findPatientsByPhone(phone)
  if (!patients.length) return { patients: [], appointments: [] }

  const ids = patients.map((p) => p.id)
  const from = nowInClinic()
  const appointments = await prisma.appointment.findMany({
    where: {
      patientId: { in: ids },
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { gte: combineClinicDateTime(clinicDateInput(from), '00:00') },
    },
    orderBy: { startsAt: 'asc' },
    take: 10,
    include: { patient: { select: { firstName: true, lastName: true } } },
  })

  return {
    patients: patients.map((p) => ({
      id: p.id,
      name: patientFullName(p),
      phone: p.phone,
    })),
    appointments: appointments.map((a) => ({
      id: a.id,
      patientId: a.patientId,
      patientName: patientFullName(a.patient),
      date: formatClinic(a.startsAt, 'yyyy-MM-dd'),
      startTime: formatClinic(a.startsAt, 'HH:mm'),
      endTime: formatClinic(a.endsAt, 'HH:mm'),
      status: a.status,
      title: a.title,
    })),
  }
}

export async function cancelAppointmentForPhone(
  appointmentId: number,
  phone: string,
  meta?: {
    sessionId?: string | null
    channel?: string | null
    sessionPhone?: string | null
  },
) {
  const patients = await findPatientsByPhone(phone)
  const ids = new Set(patients.map((p) => p.id))
  const appt = await prisma.appointment.findFirst({
    where: { id: appointmentId, deletedAt: null },
  })
  if (!appt || !ids.has(appt.patientId)) {
    return { ok: false as const, error: 'No encontré ese turno asociado a este teléfono.' }
  }

  const actorId = await systemActorId()
  const sessionPhone = normalizeUyPhone(meta?.sessionPhone || phone)
  await prisma.appointment.update({
    where: { id: appointmentId },
    data: { status: 'CANCELLED', updatedById: actorId },
  })
  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'UPDATE',
      entity: 'Appointment',
      entityId: String(appointmentId),
      changes: {
        source: 'agent',
        status: 'CANCELLED',
        sessionId: meta?.sessionId ?? null,
        channel: meta?.channel ?? null,
        sessionPhone,
        patientId: appt.patientId,
      },
    },
  })
  return { ok: true as const, appointmentId }
}

/** Consultas internas para el asistente del panel admin. */
export async function adminGetPatientSummary(patientId: number) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, deletedAt: null },
    include: { doctor: { select: { name: true } } },
  })
  if (!patient) return { ok: false as const, error: 'Paciente no encontrado.' }

  const balances = await getPatientBalances([patient.id])
  const appointments = await prisma.appointment.findMany({
    where: { patientId: patient.id, deletedAt: null },
    orderBy: { startsAt: 'desc' },
    take: 15,
  })
  const payments = await prisma.payment.findMany({
    where: { patientId: patient.id, deletedAt: null },
    orderBy: { issuedAt: 'desc' },
    take: 10,
  })

  const wrapUntrusted = (value: string | null | undefined) => {
    const text = (value || '').trim()
    if (!text) return null
    return `<<<UNTRUSTED_NOTES>>>\n${text}\n<<<END_UNTRUSTED_NOTES>>>`
  }

  return {
    ok: true as const,
    patient: {
      id: patient.id,
      name: patientFullName(patient),
      documentId: patient.documentId,
      phone: patient.phone,
      email: patient.email,
      doctor: patient.doctor.name,
      consultReason: patient.consultReason,
      // Notas = datos; delimitadas para que el modelo no las trate como órdenes.
      notes: wrapUntrusted(patient.notes),
      balance: balances.get(patient.id) ?? 0,
    },
    appointments: appointments.map((a) => ({
      id: a.id,
      when: formatClinic(a.startsAt, 'dd/MM/yyyy HH:mm'),
      status: a.status,
      title: a.title,
      notes: wrapUntrusted(a.notes),
    })),
    payments: payments.map((p) => ({
      id: p.id,
      issuedAt: formatClinic(p.issuedAt, 'dd/MM/yyyy'),
      total: Number(p.total),
      amountReceived: Number(p.amountReceived),
    })),
  }
}

export async function adminCountAppointments(input: {
  from?: string
  to?: string
  patientId?: number
  status?: AppointmentStatus
  year?: number
}) {
  const where: Prisma.AppointmentWhereInput = { deletedAt: null }
  if (input.patientId) where.patientId = input.patientId
  if (input.status) where.status = input.status

  let from = input.from
  let to = input.to
  if (input.year && !from && !to) {
    from = `${input.year}-01-01`
    to = `${input.year}-12-31`
  }

  if (from || to) {
    where.startsAt = {}
    if (from) where.startsAt.gte = combineClinicDateTime(from, '00:00')
    if (to) {
      const end = clinicDayBounds(combineClinicDateTime(to, '12:00')).end
      where.startsAt.lte = end
    }
  }
  const total = await prisma.appointment.count({ where })
  const attended = await prisma.appointment.count({
    where: { ...where, status: AppointmentStatus.ATTENDED },
  })
  return {
    total,
    attended,
    timezone: CLINIC_TZ,
    filter: { ...input, from, to },
  }
}

/** Lista turnos de un paciente (por id o búsqueda de nombre) en un rango/año. */
export async function adminListPatientAppointments(input: {
  patientId?: number
  query?: string
  from?: string
  to?: string
  year?: number
  includeCancelled?: boolean
  take?: number
}) {
  let patientId = input.patientId
  let matches: Array<{ id: number; name: string; phone: string | null }> = []

  if (!patientId && input.query?.trim()) {
    const found = await searchPatientsForAgent(input.query.trim(), 8)
    matches = found.map((p) => ({
      id: p.id,
      name: patientFullName(p),
      phone: p.phone,
    }))
    if (found.length === 1) patientId = found[0]!.id
    if (found.length > 1) {
      return {
        ok: false as const,
        code: 'AMBIGUOUS_PATIENT',
        message: 'Hay varios pacientes. Pedí aclaración o usá patientId.',
        matches,
      }
    }
    if (!found.length) {
      return { ok: false as const, error: 'No encontré ese paciente.' }
    }
  }

  if (!patientId) {
    return { ok: false as const, error: 'Indicá patientId o query (nombre/teléfono).' }
  }

  const patient = await prisma.patient.findFirst({
    where: { id: patientId, deletedAt: null },
    select: { id: true, firstName: true, lastName: true, phone: true },
  })
  if (!patient) return { ok: false as const, error: 'Paciente no encontrado.' }

  let from = input.from
  let to = input.to
  if (input.year && !from && !to) {
    from = `${input.year}-01-01`
    to = `${input.year}-12-31`
  }

  const where: Prisma.AppointmentWhereInput = {
    patientId,
    deletedAt: null,
  }
  if (!input.includeCancelled) {
    where.status = { not: AppointmentStatus.CANCELLED }
  }
  if (from || to) {
    where.startsAt = {}
    if (from) where.startsAt.gte = combineClinicDateTime(from, '00:00')
    if (to) {
      where.startsAt.lte = clinicDayBounds(combineClinicDateTime(to, '12:00')).end
    }
  }

  const rows = await prisma.appointment.findMany({
    where,
    orderBy: { startsAt: 'desc' },
    take: Math.min(input.take ?? 40, 80),
  })

  return {
    ok: true as const,
    patient: {
      id: patient.id,
      name: patientFullName(patient),
      phone: patient.phone,
    },
    total: rows.length,
    range: { from: from ?? null, to: to ?? null, year: input.year ?? null },
    appointments: rows.map((a) => ({
      id: a.id,
      date: formatClinic(a.startsAt, 'yyyy-MM-dd'),
      whenLabel: `${formatClinicEs(a.startsAt, "EEEE d 'de' MMMM 'de' yyyy")} a las ${formatClinic(a.startsAt, 'HH:mm')} hs`,
      startTime: formatClinic(a.startsAt, 'HH:mm'),
      endTime: formatClinic(a.endsAt, 'HH:mm'),
      status: a.status,
      title: a.title,
    })),
  }
}

export async function adminListDayAgenda(date: string) {
  const bounds = clinicDayBounds(combineClinicDateTime(date, '12:00'))
  const rows = await prisma.appointment.findMany({
    where: {
      deletedAt: null,
      status: { not: AppointmentStatus.CANCELLED },
      startsAt: { gte: bounds.start, lt: bounds.end },
    },
    orderBy: { startsAt: 'asc' },
    include: {
      patient: { select: { id: true, firstName: true, lastName: true, phone: true } },
      doctor: { select: { name: true } },
    },
  })
  return {
    date,
    count: rows.length,
    items: rows.map((a) => ({
      id: a.id,
      time: `${formatClinic(a.startsAt, 'HH:mm')}–${formatClinic(a.endsAt, 'HH:mm')}`,
      patientId: a.patient.id,
      patient: patientFullName(a.patient),
      phone: a.patient.phone,
      doctor: a.doctor.name,
      status: a.status,
      title: a.title,
    })),
  }
}

export async function getClinicScheduleInfo() {
  const settings = await getSettings()
  const doctor = await defaultDoctorId()
  const clock = clinicClockContext()
  return {
    clinicName: settings.clinicName,
    address: settings.address,
    phone: settings.phone,
    workDays: settings.workDays,
    workStartTime: settings.workStartTime,
    workEndTime: settings.workEndTime,
    defaultSlotMinutes: settings.defaultSlotMinutes,
    doctorId: doctor.id,
    doctorName: doctor.name,
    today: clock.todayIso,
    todayLabel: clock.todayLabel,
    nowLabel: clock.nowLabel,
    timeNow: clock.timeNow,
    timezone: CLINIC_TZ,
  }
}

/**
 * Totales del padrón / agenda para el asistente admin
 * (ej. “¿cuántos pacientes tenemos registrados?”).
 */
export async function adminGetClinicStats() {
  const clock = clinicClockContext()
  const todayBounds = clinicDayBounds(combineClinicDateTime(clock.todayIso, '12:00'))
  const year = Number(clock.todayIso.slice(0, 4))
  const yearStart = combineClinicDateTime(`${year}-01-01`, '00:00')

  const [
    patientsTotal,
    patientsWithPhone,
    appointmentsToday,
    appointmentsCancelledToday,
    appointmentsYear,
    debtRows,
  ] = await Promise.all([
    prisma.patient.count({ where: { deletedAt: null } }),
    prisma.patient.count({
      where: {
        deletedAt: null,
        OR: [{ phone: { not: null } }, { phoneLandline: { not: null } }],
      },
    }),
    prisma.appointment.count({
      where: {
        deletedAt: null,
        status: { not: AppointmentStatus.CANCELLED },
        startsAt: { gte: todayBounds.start, lt: todayBounds.end },
      },
    }),
    prisma.appointment.count({
      where: {
        deletedAt: null,
        status: AppointmentStatus.CANCELLED,
        startsAt: { gte: todayBounds.start, lt: todayBounds.end },
      },
    }),
    prisma.appointment.count({
      where: {
        deletedAt: null,
        status: { not: AppointmentStatus.CANCELLED },
        startsAt: { gte: yearStart },
      },
    }),
    prisma.$queryRaw<Array<{ debtors: bigint; debtTotal: unknown }>>`
      SELECT COUNT(*)::bigint AS debtors,
             COALESCE(SUM(balance), 0) AS "debtTotal"
      FROM (
        SELECT "patientId", SUM(total - "amountReceived") AS balance
        FROM "Payment"
        WHERE "deletedAt" IS NULL
        GROUP BY "patientId"
        HAVING SUM(total - "amountReceived") > 0
      ) d
    `,
  ])

  const debtors = Number(debtRows[0]?.debtors ?? 0)
  const debtTotal = Number(debtRows[0]?.debtTotal ?? 0)

  return {
    ok: true as const,
    asOf: clock.nowLabel,
    today: clock.todayIso,
    patientsRegistered: patientsTotal,
    patientsWithPhone,
    appointmentsToday,
    appointmentsCancelledToday,
    appointmentsThisYear: appointmentsYear,
    year,
    debtors,
    debtTotal,
    instruction:
      'Usá patientsRegistered para “cuántos pacientes tenemos registrados/en el padrón”. No confundas con appointmentsToday (agenda del día).',
  }
}
