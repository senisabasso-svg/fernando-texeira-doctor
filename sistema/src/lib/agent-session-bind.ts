import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeUyPhone } from '@/lib/phone'

export type AgentChannel = 'web' | 'whatsapp' | 'admin'

/**
 * Persiste sessionId → phone (canal web). Upsert liviano vía `prisma db push`.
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

  await prisma.agentSessionBind.upsert({
    where: { sessionId },
    create: {
      sessionId,
      phone,
      channel: input.channel || 'web',
      patientId: input.patientId ?? null,
    },
    update: {
      phone,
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

export type SlotRef = { date: string; startTime: string; endTime?: string }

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
