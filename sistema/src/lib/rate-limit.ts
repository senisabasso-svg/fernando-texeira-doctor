/**
 * Rate limit en memoria (proceso). Suficiente para un solo nodo Railway;
 * no es un cluster store. Claves tipicas: `chat:ip:…`, `chat:session:…`, `wa:phone:…`.
 */

type Bucket = { timestamps: number[] }

const buckets = new Map<string, Bucket>()

export type RateLimitResult = {
  ok: boolean
  remaining: number
  retryAfterSec: number
}

export function checkRateLimit(
  key: string,
  opts: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now()
  const windowStart = now - opts.windowMs
  let bucket = buckets.get(key)
  if (!bucket) {
    bucket = { timestamps: [] }
    buckets.set(key, bucket)
  }
  bucket.timestamps = bucket.timestamps.filter((t) => t > windowStart)
  if (bucket.timestamps.length >= opts.limit) {
    const oldest = bucket.timestamps[0] ?? now
    const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000))
    return { ok: false, remaining: 0, retryAfterSec }
  }
  bucket.timestamps.push(now)
  return {
    ok: true,
    remaining: Math.max(0, opts.limit - bucket.timestamps.length),
    retryAfterSec: 0,
  }
}

/** Evita crecimiento indefinido del Map en procesos longevos. */
export function pruneRateLimitBuckets(maxKeys = 5000) {
  if (buckets.size <= maxKeys) return
  const excess = buckets.size - maxKeys
  let i = 0
  for (const key of buckets.keys()) {
    buckets.delete(key)
    i += 1
    if (i >= excess) break
  }
}
