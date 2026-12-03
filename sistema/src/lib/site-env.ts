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

function resolveAdminPassword(): string {
  const fromEnv = process.env.ADMIN_PASSWORD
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
}

/** Para seed / checks fuera del objeto siteEnv (evita defaults silenciosos). */
export function resolveSeedAdminPassword(): string {
  const fromEnv = process.env.SEED_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD
  if (isProductionRuntime()) {
    if (!fromEnv) {
      throw new Error('Missing env var: SEED_ADMIN_PASSWORD (o ADMIN_PASSWORD) — obligatorio en producción')
    }
    assertProdSecret('SEED_ADMIN_PASSWORD', fromEnv, MIN_PROD_PASSWORD_LEN)
    return fromEnv
  }
  return fromEnv || DEV_ADMIN_PASSWORD
}
