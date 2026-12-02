import { AppointmentStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getSettings, isWorkDay, parseTimeToMinutes, minutesToTime } from '@/lib/settings'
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
import { phoneSearchVariants, normalizeUyPhone } from '@/lib/phone'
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

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { firstName: 'Paciente', lastName: 'WhatsApp' }
  if (parts.length === 1) return { firstName: parts[0]!, lastName: '—' }
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') }
}

export async function findPatientsByPhone(phone: string) {
  const variants = phoneSearchVariants(phone)
  if (!variants.length) return []

  const or: Prisma.PatientWhereInput[] = []
  for (const v of variants) {
    or.push(
      { phone: { contains: v } },
      { phoneLandline: { contains: v } },
      { notes: { contains: v, mode: 'insensitive' } },
    )
  }

  return prisma.patient.findMany({
    where: { deletedAt: null, OR: or },
    take: 10,
    orderBy: { updatedAt: 'desc' },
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

export async function findOrCreatePatient(input: {
  fullName?: string
  firstName?: string
  lastName?: string
  phone?: string
  reason?: string
  contactPhone?: string
}) {
  const phone = normalizeUyPhone(input.phone || input.contactPhone)
  if (phone) {
    const existing = await findPatientsByPhone(phone)
    if (existing[0]) {
      const updates: Prisma.PatientUpdateInput = {}
      if (input.fullName || input.firstName) {
        const names = input.firstName
          ? { firstName: input.firstName.trim(), lastName: (input.lastName ?? '—').trim() }
          : splitName(input.fullName!)
        if (
          existing[0].firstName === 'Paciente' ||
          existing[0].lastName === '—' ||
          existing[0].lastName === '-'
        ) {
          updates.firstName = names.firstName
          updates.lastName = names.lastName
        }
      }
      if (input.reason?.trim()) updates.consultReason = input.reason.trim()
      if (Object.keys(updates).length) {
        await prisma.patient.update({ where: { id: existing[0].id }, data: updates })
      }
      return {
        created: false,
        patient: await prisma.patient.findUniqueOrThrow({ where: { id: existing[0].id } }),
      }
    }
  }

  const names = input.firstName
    ? { firstName: input.firstName.trim(), lastName: (input.lastName ?? '—').trim() || '—' }
    : splitName(input.fullName || 'Paciente WhatsApp')

  const doctor = await defaultDoctorId()
  const actorId = await systemActorId()

  const patient = await prisma.patient.create({
    data: {
      firstName: names.firstName,
      lastName: names.lastName,
      phone,
      doctorId: doctor.id,
      consultReason: input.reason?.trim() || null,
      referralSource: 'WhatsApp / Agente IA',
      notes: phone ? `Tel. origen agente: ${phone}` : null,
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

  return { created: true, patient }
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
  doctorId?: string
}) {
  const settings = await getSettings()
  const doctor = input.doctorId
    ? { id: input.doctorId }
    : await defaultDoctorId()
  const duration = Math.max(15, input.durationMinutes ?? settings.defaultSlotMinutes)
  const dayStart = combineClinicDateTime(input.date, '12:00')
  if (!isWorkDay(settings.workDays, dayStart)) {
    return {
      ok: false as const,
      date: input.date,
      reason: 'Ese día no es laborable según la configuración del consultorio.',
      slots: [] as Array<{ startTime: string; endTime: string }>,
    }
  }

  const workStart = parseTimeToMinutes(settings.workStartTime)
  const workEnd = parseTimeToMinutes(settings.workEndTime)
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
    workHours: `${settings.workStartTime}–${settings.workEndTime}`,
    slots: slots.slice(0, 24),
  }
}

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
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.startTime)) {
    return { ok: false as const, error: 'Fecha u hora inválida. Usá YYYY-MM-DD y HH:mm.' }
  }

  let patientId = input.patientId
  if (!patientId) {
    const { patient } = await findOrCreatePatient({
      fullName: input.fullName,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      contactPhone: input.contactPhone,
      reason: input.reason,
    })
    patientId = patient.id
  } else {
    const exists = await prisma.patient.findFirst({
      where: { id: patientId, deletedAt: null },
      select: { id: true },
    })
    if (!exists) return { ok: false as const, error: 'Paciente no encontrado.' }
  }

  const patient = await prisma.patient.findUniqueOrThrow({ where: { id: patientId } })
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
      error: 'No se puede agendar en un horario que ya pasó. Pedí un hueco futuro con list_available_slots.',
    }
  }

  if (!isWorkDay(settings.workDays, startsAt)) {
    return { ok: false as const, error: 'Ese día no es laborable en el consultorio.' }
  }

  const startM = parseTimeToMinutes(input.startTime)
  const endM = parseTimeToMinutes(endTime)
  const workStart = parseTimeToMinutes(settings.workStartTime)
  const workEnd = parseTimeToMinutes(settings.workEndTime)
  if (startM < workStart || endM > workEnd) {
    return {
      ok: false as const,
      error: `Horario fuera de atención (${settings.workStartTime}–${settings.workEndTime}).`,
    }
  }

  const clash = await hasOverlap(doctor.id, startsAt, endsAt)
  if (clash) {
    const alt = await listAvailableSlots({
      date: input.date,
      durationMinutes: duration,
      doctorId: doctor.id,
    })
    return {
      ok: false as const,
      error: 'Ese horario ya está ocupado.',
      conflict: `${patientFullName(clash.patient)} ${formatClinic(clash.startsAt, 'HH:mm')}–${formatClinic(clash.endsAt, 'HH:mm')}`,
      availableSameDay: alt.slots.slice(0, 6),
    }
  }

  const actorId = await systemActorId()
  const noteParts = [
    input.reason?.trim(),
    input.notes?.trim(),
    'Agendado por agente IA',
  ].filter(Boolean)

  const created = await prisma.appointment.create({
    data: {
      patientId,
      doctorId: patient.doctorId || doctor.id,
      startsAt,
      endsAt,
      status: 'SCHEDULED',
      title: input.reason?.trim() || null,
      notes: noteParts.join(' · '),
      createdById: actorId,
      updatedById: actorId,
    },
  })

  await prisma.auditLog.create({
    data: {
      userId: actorId,
      action: 'CREATE',
      entity: 'Appointment',
      entityId: String(created.id),
      changes: {
        source: 'agent',
        patientId,
        startsAt,
        endsAt,
        reason: input.reason ?? null,
      },
    },
  })

  return {
    ok: true as const,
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
    instruction:
      'Al confirmar al paciente, copiá whenLabel tal cual. No cambies el nombre del día.',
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

export async function cancelAppointmentForPhone(appointmentId: number, phone: string) {
  const patients = await findPatientsByPhone(phone)
  const ids = new Set(patients.map((p) => p.id))
  const appt = await prisma.appointment.findFirst({
    where: { id: appointmentId, deletedAt: null },
  })
  if (!appt || !ids.has(appt.patientId)) {
    return { ok: false as const, error: 'No encontré ese turno asociado a este teléfono.' }
  }

  const actorId = await systemActorId()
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
      changes: { source: 'agent', status: 'CANCELLED' },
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
      notes: patient.notes,
      balance: balances.get(patient.id) ?? 0,
    },
    appointments: appointments.map((a) => ({
      id: a.id,
      when: formatClinic(a.startsAt, 'dd/MM/yyyy HH:mm'),
      status: a.status,
      title: a.title,
      notes: a.notes,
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
}) {
  const where: Prisma.AppointmentWhereInput = { deletedAt: null }
  if (input.patientId) where.patientId = input.patientId
  if (input.status) where.status = input.status
  if (input.from || input.to) {
    where.startsAt = {}
    if (input.from) where.startsAt.gte = combineClinicDateTime(input.from, '00:00')
    if (input.to) {
      const end = clinicDayBounds(combineClinicDateTime(input.to, '12:00')).end
      where.startsAt.lte = end
    }
  }
  const total = await prisma.appointment.count({ where })
  return { total, timezone: CLINIC_TZ, filter: input }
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
