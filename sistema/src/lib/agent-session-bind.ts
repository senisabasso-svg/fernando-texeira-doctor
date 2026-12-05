import { randomUUID } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeUyPhone } from '@/lib/phone'

export type AgentChannel = 'web' | 'whatsapp' | 'admin'

/** Sesión web fuerte: `web:` + UUID v4 (impredecible). */
const WEB_SESSION_RE =
  /^web:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isValidWebSessionId(sessionId?: string | null): boolean {
  return Boolean(sessionId && WEB_SESSION_RE.test(sessionId.trim()))
}

/** Acepta sesión web UUID; si viene basura o vacío, mint nueva. WA `wa:…` se deja igual. */
export function normalizeOrMintSessionId(
  raw?: string | null,
  channel: AgentChannel | string = 'web',
): string {
  const id = raw?.trim() || ''
  if (channel === 'whatsapp' || id.startsWith('wa:')) {
    return id || `wa:unknown`
  }
  if (isValidWebSessionId(id)) return id
  return `web:${randomUUID()}`
}

// ── BUG-11 + bind de sesión ───────────────────────────────────────────────────

/**
 * Persiste sessionId → phone (canal web). BUG-11: inmutable tras el primer bind.
 * Si la sesión ya tiene un teléfono diferente, el nuevo se ignora y se devuelve el existente.
 */
export async function bindSessionPhone(input: {
  sessionId?: string | null
  phone?: string | null
  channel?: AgentChannel | string | null
  patientId?: number | null
}): Promise<string | null> {
  const sessionId = input.sessionId?.trim()
  const phone = normalizeUyPhone(input.phone)
  if (!sessionId || !phone) return null

  // BUG-11: Comprobar si ya hay un bind para esta sesión
  const existing = await prisma.agentSessionBind.findUnique({
    where: { sessionId },
    select: { phone: true, patientId: true },
  })

  if (existing) {
    const existingPhone = normalizeUyPhone(existing.phone) ?? existing.phone
    if (existingPhone && existingPhone !== phone) {
      // Sesión ya vinculada a otro teléfono — no remplazar (BUG-11 identidad inmutable)
      console.warn(
        `[agent-session-bind] Session ${sessionId} already bound to ${existingPhone}; ignoring rebind to ${phone}`,
      )
      // Solo actualizar patientId si no estaba seteado
      if (input.patientId != null && !existing.patientId) {
        await prisma.agentSessionBind.update({
          where: { sessionId },
          data: { patientId: input.patientId },
        })
      }
      return existingPhone
    }
    // Mismo teléfono: actualizar solo patientId si corresponde
    if (input.patientId != null) {
      await prisma.agentSessionBind.update({
        where: { sessionId },
        data: { patientId: input.patientId },
      })
    }
    return phone
  }

  // Primer bind: crear el registro (upsert protege contra carrera doble-request)
  await prisma.agentSessionBind.upsert({
    where: { sessionId },
    create: {
      sessionId,
      phone,
      channel: input.channel || 'web',
      patientId: input.patientId ?? null,
    },
    update: {
      // No sobreescribir phone tras primer bind (ya chequeamos arriba que no existe)
      channel: input.channel || 'web',
      ...(input.patientId != null ? { patientId: input.patientId } : {}),
    },
  })
  return phone
}

export async function getBoundPhone(sessionId?: string | null): Promise<string | null> {
  const id = sessionId?.trim()
  if (!id) return null
  const row = await prisma.agentSessionBind.findUnique({
    where: { sessionId: id },
    select: { phone: true },
  })
  return normalizeUyPhone(row?.phone) || null
}

/** IDs de turnos agendados en esta sesión (alcance web para list/cancel). */
export async function getBookedAppointmentIds(
  sessionId?: string | null,
): Promise<number[]> {
  const id = sessionId?.trim()
  if (!id) return []
  const row = await prisma.agentSessionBind.findUnique({
    where: { sessionId: id },
    select: { bookedAppointmentIds: true },
  })
  return Array.isArray(row?.bookedAppointmentIds) ? row!.bookedAppointmentIds : []
}

/** Acumula appointmentId en la sesión tras un book ok (web). */
export async function rememberBookedAppointment(
  sessionId: string | null | undefined,
  appointmentId: number | null | undefined,
): Promise<void> {
  const id = sessionId?.trim()
  if (!id || !appointmentId || !Number.isFinite(appointmentId)) return
  await ensureSessionRow(id)
  const row = await prisma.agentSessionBind.findUnique({
    where: { sessionId: id },
    select: { bookedAppointmentIds: true },
  })
  const prev = Array.isArray(row?.bookedAppointmentIds) ? row!.bookedAppointmentIds : []
  if (prev.includes(appointmentId)) return
  await prisma.agentSessionBind.update({
    where: { sessionId: id },
    data: { bookedAppointmentIds: [...prev, appointmentId] },
  })
}

/** Slot ofrecido/propuesto. durationMinutes se usa para detectar SCHEDULE_CHANGED. */
export type SlotRef = { date: string; startTime: string; endTime?: string; durationMinutes?: number }

async function ensureSessionRow(sessionId: string) {
  const existing = await prisma.agentSessionBind.findUnique({ where: { sessionId } })
  if (existing) return existing
  const fromWa = sessionId.startsWith('wa:')
    ? normalizeUyPhone(sessionId.slice(3))
    : null
  return prisma.agentSessionBind.create({
    data: {
      sessionId,
      phone: fromWa || 'unset',
      channel: fromWa ? 'whatsapp' : 'web',
    },
  })
}

export async function saveOfferedSlots(sessionId: string | null | undefined, slots: SlotRef[]) {
  const id = sessionId?.trim()
  if (!id) return
  await ensureSessionRow(id)
  await prisma.agentSessionBind.update({
    where: { sessionId: id },
    data: { offeredSlots: slots },
  })
}

export async function saveProposedSlot(sessionId: string | null | undefined, slot: SlotRef | null) {
  const id = sessionId?.trim()
  if (!id) return
  await ensureSessionRow(id)
  await prisma.agentSessionBind.update({
    where: { sessionId: id },
    data: { proposedSlot: slot === null ? Prisma.JsonNull : slot },
  })
}

export async function getSessionBookingState(sessionId?: string | null) {
  const id = sessionId?.trim()
  if (!id) return { offeredSlots: [] as SlotRef[], proposedSlot: null as SlotRef | null }
  const row = await prisma.agentSessionBind.findUnique({ where: { sessionId: id } })
  const offeredSlots = Array.isArray(row?.offeredSlots) ? (row!.offeredSlots as SlotRef[]) : []
  const proposedSlot =
    row?.proposedSlot && typeof row.proposedSlot === 'object'
      ? (row.proposedSlot as SlotRef)
      : null
  return { offeredSlots, proposedSlot }
}

export function slotKey(s: { date: string; startTime: string }) {
  return `${s.date}|${s.startTime}`
}

/**
 * Teléfono confiable para tools públicos.
 * - WhatsApp / transporte: solo `contactPhone` del canal (nunca el del modelo).
 * - Web: solo el bind sessionId→phone (tras find_or_create / book exitoso).
 */
export async function resolveTrustedPhone(input: {
  contactPhone?: string | null
  sessionId?: string | null
}): Promise<string | null> {
  const fromContact = normalizeUyPhone(input.contactPhone)
  if (fromContact) return fromContact
  return getBoundPhone(input.sessionId)
}
