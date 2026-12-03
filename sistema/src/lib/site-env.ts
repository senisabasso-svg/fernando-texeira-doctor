const DEV_JWT_FALLBACK = 'dev-change-me-in-production'
const DEV_ADMIN_PASSWORD = 'Admin123!'

/** Valores conocidos que nunca deben usarse en producción. */
const INSECURE_SECRETS = new Set([
  DEV_JWT_FALLBACK,
  DEV_ADMIN_PASSWORD,
  'Doctor123!',
  'Asistente123!',
  'cambiá-esto-por-un-secreto-largo',
  'change-me',
  'secret',
])

const MIN_PROD_SECRET_LEN = 32
const MIN_PROD_PASSWORD_LEN = 12

/**
 * Runtime real de servicio (Railway / `next start`), no `next build`.
 * `next build` también setea NODE_ENV=production; si falláramos ahí
 * romperíamos CI/local sin secretos de prod.
 */
export function isProductionRuntime(): boolean {
  if (process.env.NEXT_PHASE === 'phase-production-build') return false
  return process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT)
}

export function isInsecureSecret(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  if (INSECURE_SECRETS.has(v)) return true
  return false
}

function assertProdSecret(name: string, value: string, minLen: number) {
  if (value.length < minLen || isInsecureSecret(value)) {
    throw new Error(
      `[site-env] ${name} inseguro o ausente en producción (mín. ${minLen} chars; no uses defaults de ejemplo).`,
    )
  }
}

function resolveJwtSecret(): string {
  const fromEnv = process.env.JWT_SECRET ?? process.env.AUTH_SECRET
  if (isProductionRuntime()) {
    if (!fromEnv) {
      throw new Error('Missing env var: JWT_SECRET (o AUTH_SECRET) — obligatorio en producción')
    }
    assertProdSecret('JWT_SECRET', fromEnv, MIN_PROD_SECRET_LEN)
    return fromEnv
  }
  return fromEnv || DEV_JWT_FALLBACK
}

function envTrim(name: string): string {
  return (process.env[name] ?? '').trim()
}

function resolveAdminPassword(): string {
  const fromEnv = envTrim('ADMIN_PASSWORD')
  if (isProductionRuntime()) {
    if (!fromEnv) {
      throw new Error('Missing env var: ADMIN_PASSWORD — obligatorio en producción')
    }
    assertProdSecret('ADMIN_PASSWORD', fromEnv, MIN_PROD_PASSWORD_LEN)
    return fromEnv
  }
  return fromEnv || DEV_ADMIN_PASSWORD
}

/** Env del chat/web/WhatsApp (antes en server/). */
export const siteEnv = {
  jwtSecret: resolveJwtSecret(),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? process.env.AUTH_URL ?? '',
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@consultorio.local',
  adminPassword: resolveAdminPassword(),
  uploadsDir: process.env.UPLOADS_DIR ?? 'uploads',
  geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
  whatsappVerifyToken: (process.env.WHATSAPP_VERIFY_TOKEN ?? '').trim(),
  whatsappToken: (process.env.WHATSAPP_TOKEN ?? '').trim(),
  whatsappPhoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim(),
  whatsappApiBase: (process.env.WHATSAPP_API_BASE ?? 'https://graph.facebook.com/v21.0').trim(),
  /** App Secret de Meta (Settings → Basic). Firma del webhook; no es el token de envío. */
  whatsappAppSecret: (process.env.WHATSAPP_APP_SECRET ?? '').trim(),
}

/**
 * Password para crear User ADMIN en seed.
 * - `""` cuenta como no seteado (Railway a veces deja la var vacía).
 * - Si `SEED_ADMIN_PASSWORD` sigue en Admin123! pero `ADMIN_PASSWORD` es fuerte → usa ADMIN.
 */
export function resolveSeedAdminPassword(): string {
  const seed = envTrim('SEED_ADMIN_PASSWORD')
  const admin = envTrim('ADMIN_PASSWORD')
  if (isProductionRuntime()) {
    const seedOk = seed && !isInsecureSecret(seed) && seed.length >= MIN_PROD_PASSWORD_LEN
    const chosen = seedOk ? seed : admin
    if (!chosen) {
      throw new Error('Missing env var: SEED_ADMIN_PASSWORD (o ADMIN_PASSWORD) — obligatorio al crear admin')
    }
    assertProdSecret(seedOk ? 'SEED_ADMIN_PASSWORD' : 'ADMIN_PASSWORD', chosen, MIN_PROD_PASSWORD_LEN)
    if (seed && !seedOk) {
      console.warn('[site-env] SEED_ADMIN_PASSWORD inseguro/vacío; usando ADMIN_PASSWORD')
    }
    return chosen
  }
  return seed || admin || DEV_ADMIN_PASSWORD
}
