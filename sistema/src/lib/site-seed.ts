import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { isInsecureSecret, isProductionRuntime, siteEnv } from '@/lib/site-env'
import { DEFAULT_ASSETS } from '@/lib/default-assets'
import { DEFAULT_KNOWLEDGE } from '@/clinic/defaultKnowledge'
import { invalidateKnowledgeCache } from '@/clinic/knowledgeStore'

let seeded = false

/** Idempotent bootstrap: SiteAdmin + assets + knowledge. */
export async function ensureSiteSeed() {
  if (seeded) return
  const email = siteEnv.adminEmail.toLowerCase()
  const existing = await prisma.siteAdmin.findUnique({ where: { email } })

  if (!existing) {
    if (isProductionRuntime() && isInsecureSecret(siteEnv.adminPassword)) {
      throw new Error(
        `[site-seed] No se crea SiteAdmin con password inseguro. Definí ADMIN_PASSWORD fuerte en el entorno.`,
      )
    }
    const passwordHash = await bcrypt.hash(siteEnv.adminPassword, 10)
    await prisma.siteAdmin.create({ data: { email, passwordHash } })
    console.log(`[site-seed] SiteAdmin created: ${email}`)
  } else if (process.env.ADMIN_PASSWORD && !isInsecureSecret(siteEnv.adminPassword)) {
    // Rotación: ADMIN_PASSWORD explícito y fuerte → alinear hash (migración desde Admin123!).
    const matches = await bcrypt.compare(siteEnv.adminPassword, existing.passwordHash)
    if (!matches) {
      await prisma.siteAdmin.update({
        where: { id: existing.id },
        data: { passwordHash: await bcrypt.hash(siteEnv.adminPassword, 10) },
      })
      console.log(`[site-seed] SiteAdmin password synced from ADMIN_PASSWORD: ${email}`)
    }
  }

  for (const asset of DEFAULT_ASSETS) {
    await prisma.siteAsset.upsert({
      where: { key: asset.key },
      create: asset,
      update: { label: asset.label, sortOrder: asset.sortOrder },
    })
  }

  let knowledgeCreated = 0
  let knowledgePatched = 0
  for (const item of DEFAULT_KNOWLEDGE) {
    const found = await prisma.knowledgeChunk.findUnique({ where: { slug: item.slug } })
    if (!found) {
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
      continue
    }
    // Patches conocidos (pedidos staff) sobre defaults todavía sin el dato nuevo.
    const needsOrtoInterproximal =
      item.slug === 'ortodoncia' &&
      found.context.includes('brackets') &&
      !found.context.includes('interproximal')
    const needsCompraAgil =
      item.slug === 'precios-evaluacion' &&
      found.context.includes('Medios de pago') &&
      !/compra\s*ágil/i.test(found.context)
    if (needsOrtoInterproximal || needsCompraAgil) {
      await prisma.knowledgeChunk.update({
        where: { slug: item.slug },
        data: {
          context: item.context,
          ...(needsCompraAgil ? { keywords: [...item.keywords] } : {}),
        },
      })
      knowledgePatched += 1
    }
  }
  if (knowledgeCreated > 0 || knowledgePatched > 0) {
    console.log(
      `[site-seed] Knowledge chunks seeded: ${knowledgeCreated}, patched: ${knowledgePatched}`,
    )
    invalidateKnowledgeCache()
  }
  seeded = true
}
