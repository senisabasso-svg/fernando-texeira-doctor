function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback
  if (!value) throw new Error(`Missing env var: ${name}`)
  return value
}

/** Env del chat/web/WhatsApp (antes en server/). */
export const siteEnv = {
  jwtSecret: required('JWT_SECRET', process.env.AUTH_SECRET ?? 'dev-change-me-in-production'),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? process.env.AUTH_URL ?? '',
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@consultorio.local',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'Admin123!',
  uploadsDir: process.env.UPLOADS_DIR ?? 'uploads',
  geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
  whatsappVerifyToken: (process.env.WHATSAPP_VERIFY_TOKEN ?? '').trim(),
  whatsappToken: (process.env.WHATSAPP_TOKEN ?? '').trim(),
  whatsappPhoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID ?? '').trim(),
  whatsappApiBase: (process.env.WHATSAPP_API_BASE ?? 'https://graph.facebook.com/v21.0').trim(),
}
