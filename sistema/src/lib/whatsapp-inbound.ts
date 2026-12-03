import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

/** Inserta el wamid; false si Meta (u otro worker) ya lo reclamó. */
export async function claimWhatsAppWamid(wamid: string, phone: string): Promise<boolean> {
  const id = wamid.trim()
  if (!id) return true
  try {
    await prisma.whatsAppInbound.create({
      data: { wamid: id, phone: phone || null, status: 'processing' },
    })
    return true
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      console.log(`[whatsapp] duplicate wamid skipped id=${id}`)
      return false
    }
    throw err
  }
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
