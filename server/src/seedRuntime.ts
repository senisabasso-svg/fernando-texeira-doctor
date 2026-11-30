import bcrypt from 'bcryptjs'
import { prisma } from './prisma.js'
import { env } from './env.js'
import { DEFAULT_ASSETS } from './defaultAssets.js'
import { DEFAULT_KNOWLEDGE } from './clinic/defaultKnowledge.js'
import { invalidateKnowledgeCache } from './clinic/knowledgeStore.js'

/** Idempotent bootstrap for Railway: admin + default web assets + knowledge. */
export async function ensureSeed() {
  const email = env.adminEmail.toLowerCase()
  const existing = await prisma.admin.findUnique({ where: { email } })
  if (!existing) {
    const passwordHash = await bcrypt.hash(env.adminPassword, 10)
    await prisma.admin.create({
      data: { email, passwordHash },
    })
    console.log(`Admin created: ${email}`)
  }

  for (const asset of DEFAULT_ASSETS) {
    await prisma.siteAsset.upsert({
      where: { key: asset.key },
      create: asset,
      update: {
        label: asset.label,
        sortOrder: asset.sortOrder,
      },
    })
  }

  let knowledgeCreated = 0
  for (const item of DEFAULT_KNOWLEDGE) {
    const found = await prisma.knowledgeChunk.findUnique({ where: { slug: item.slug } })
    if (found) continue
    await prisma.knowledgeChunk.create({
      data: {
        slug: item.slug,
        topic: item.topic,
        keywords: [...item.keywords],
        context: item.context,
        channel: item.channel,
        sortOrder: item.sortOrder,
        active: true,
      },
    })
    knowledgeCreated += 1
  }
  if (knowledgeCreated > 0) {
    console.log(`Knowledge chunks seeded: ${knowledgeCreated}`)
    invalidateKnowledgeCache()
  }
}
