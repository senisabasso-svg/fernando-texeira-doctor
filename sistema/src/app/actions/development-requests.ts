'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireSession } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const messageSchema = z.object({
  message: z.string().trim().min(3, 'Escribí al menos unas palabras.').max(4000),
})

const replySchema = z.object({
  requestId: z.string().trim().min(1),
  message: z.string().trim().min(1, 'Escribí un comentario.').max(4000),
})

export async function createDevelopmentRequest(input: { message: string }) {
  const session = await requireSession()
  const data = messageSchema.parse(input)

  await prisma.developmentRequest.create({
    data: {
      message: data.message,
      authorId: session.user.id,
      authorName: session.user.name || session.user.email || 'Usuario',
    },
  })

  revalidatePath('/solicitudes-desarrollo')
}

export async function createDevelopmentRequestReply(input: {
  requestId: string
  message: string
}) {
  const session = await requireSession()
  const data = replySchema.parse(input)

  const request = await prisma.developmentRequest.findUnique({
    where: { id: data.requestId },
    select: { id: true },
  })
  if (!request) {
    throw new Error('No encontré esa solicitud.')
  }

  await prisma.developmentRequestReply.create({
    data: {
      requestId: data.requestId,
      message: data.message,
      authorId: session.user.id,
      authorName: session.user.name || session.user.email || 'Usuario',
    },
  })

  revalidatePath('/solicitudes-desarrollo')
}
