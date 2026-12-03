export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  try {
    const { ensureSiteSeed } = await import('@/lib/site-seed')
    await ensureSiteSeed()
  } catch (err) {
    console.error('[instrumentation] site seed failed', err)
    const { isProductionRuntime } = await import('@/lib/site-env')
    // En prod no tragar el error: secretos/seed rotos deben tumbar el boot.
    if (isProductionRuntime()) throw err
  }

  try {
    const { ensureAgendaCategoryColors } = await import('@/lib/sync-appointment-category-colors')
    await ensureAgendaCategoryColors()
  } catch (err) {
    console.error('[instrumentation] agenda category colors sync failed', err)
  }
}
