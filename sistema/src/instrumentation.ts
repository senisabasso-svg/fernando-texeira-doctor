export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  try {
    const { ensureSiteSeed } = await import('@/lib/site-seed')
    await ensureSiteSeed()
  } catch (err) {
    console.error('[instrumentation] site seed failed', err)
  }
}
