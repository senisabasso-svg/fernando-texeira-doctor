import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export type WaInboundPayload = {
  message: Record<string, unknown>
  phoneNumberId: string
}

type ExtractedInbound = {
  wamid: string
  phone: string
  phoneNumberId: string
  message: Record<string, unknown>
}

function extractInboundsFromBody(body: unknown): ExtractedInbound[] {
  if (!body || typeof body !== 'object') return []
  const root = body as {
    entry?: Array<{ changes?: Array<{ value?: {
      messages?: Array<Record<string, unknown>>
      metadata?: { phone_number_id?: string }
    } }> }>
    field?: string
    value?: {
      messages?: Array<Record<string, unknown>>
      metadata?: { phone_number_id?: string }
    }
  }

  const values =
    root.entry?.flatMap((e) => e.changes ?? []).map((c) => c.value).filter(Boolean) ??
    (root.field === 'messages' && root.value ? [root.value] : [])

  const envPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim()
  const out: ExtractedInbound[] = []

  for (const value of values) {
    if (!value?.messages?.length) continue
    const phoneNumberId = envPhoneId || value.metadata?.phone_number_id || ''
    for (const message of value.messages) {
      const wamid = String(message.id ?? '').trim()
      const phone = String(message.from ?? '').trim()
      if (!wamid || !phone) continue
      out.push({ wamid, phone, phoneNumberId, message })
    }
  }
  return out
}

/**
 * Persiste mensajes como `pending` ANTES del ACK 200.
 * Devuelve wamids nuevos (no duplicados). Si falla DB → el caller debe 5xx para que Meta reintente.
 */
export async function enqueueWhatsAppInboundFromBody(body: unknown): Promise<string[]> {
  const items = extractInboundsFromBody(body)
  const enqueued: string[] = []

  for (const item of items) {
    try {
      const payload: WaInboundPayload = {
        message: item.message,
        phoneNumberId: item.phoneNumberId,
      }
      await prisma.whatsAppInbound.create({
        data: {
          wamid: item.wamid,
          phone: item.phone,
          phoneNumberId: item.phoneNumberId || null,
          payload: payload as Prisma.InputJsonValue,
          status: 'pending',
        },
      })
      enqueued.push(item.wamid)
      console.log(`[whatsapp] inbound enqueued wamid=${item.wamid} phone=${item.phone}`)
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        console.log(`[whatsapp] duplicate wamid skipped id=${item.wamid}`)
        continue
      }
      throw err
    }
  }

  return enqueued
}

export async function finishWhatsAppWamid(wamid: string, status: 'done' | 'failed') {
  const id = wamid.trim()
  if (!id) return
  try {
    await prisma.whatsAppInbound.update({
      where: { wamid: id },
      data: { status, processedAt: new Date() },
    })
  } catch (err) {
    console.warn('[whatsapp] finish wamid failed', id, err)
  }
}

/** Toma jobs pending (+ processing viejos) para procesar / reintentar. */
export async function takeWhatsAppInboundJobs(preferWamids: string[] = []) {
  const staleBefore = new Date(Date.now() - 3 * 60_000)
  const rows = await prisma.whatsAppInbound.findMany({
    where: {
      OR: [
        ...(preferWamids.length
          ? [{ wamid: { in: preferWamids }, status: { in: ['pending', 'processing'] } }]
          : []),
        { status: 'pending' },
        { status: 'processing', updatedAt: { lt: staleBefore } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take: 25,
  })

  // Dedup por wamid
  const seen = new Set<string>()
  return rows.filter((r) => {
    if (seen.has(r.wamid)) return false
    seen.add(r.wamid)
    return true
  })
}

export async function markWhatsAppInboundProcessing(wamid: string) {
  await prisma.whatsAppInbound.update({
    where: { wamid },
    data: { status: 'processing' },
  })
}

/**
 * Un inbound a la vez por teléfono (reentregas / doble “sí”).
 * El lock es transaccional (pg_advisory_xact_lock) y cubre Gemini.
 */
export async function withWhatsAppPhoneLock<T>(phone: string, fn: () => Promise<T>): Promise<T> {
  const key = `wa:${phone}`
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`
      return fn()
    },
    { maxWait: 30_000, timeout: 180_000 },
  )
}
