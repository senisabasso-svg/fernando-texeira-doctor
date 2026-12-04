'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireSession } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const schema = z.object({
  message: z.string().trim().min(3, 'Escribí al menos unas palabras.').max(4000),
})

export async function createDevelopmentRequest(input: { message: string }) {
  const session = await requireSession()
  const data = schema.parse(input)

  await prisma.developmentRequest.create({
    data: {
      message: data.message,
      authorId: session.user.id,
      authorName: session.user.name || session.user.email || 'Usuario',
    },
  })

  revalidatePath('/solicitudes-desarrollo')
}
