import { after, NextResponse } from 'next/server'
import { ensureSiteSeed } from '@/lib/site-seed'
import { isProductionRuntime, siteEnv } from '@/lib/site-env'
import { handleWhatsAppWebhookBody, verifyWhatsAppWebhook } from '@/lib/whatsapp'
import { verifyWhatsAppSignature } from '@/lib/whatsapp-signature'

export async function GET(req: Request) {
  const challenge = verifyWhatsAppWebhook(new URL(req.url))
  if (challenge != null) {
    return new NextResponse(challenge, { status: 200 })
  }
  return new NextResponse('Forbidden', { status: 403 })
}

export async function POST(req: Request) {
  // Body crudo primero: la firma HMAC se calcula sobre exactamente esos bytes.
  const rawBody = await req.text()
  const signature = req.headers.get('x-hub-signature-256')
  const appSecret = siteEnv.whatsappAppSecret

  if (!appSecret) {
    if (isProductionRuntime()) {
      console.error('[whatsapp] WHATSAPP_APP_SECRET ausente — rechazo POST')
      return new NextResponse('Webhook misconfigured', { status: 503 })
    }
    console.warn('[whatsapp] WHATSAPP_APP_SECRET ausente; skip firma (solo dev)')
  } else if (!verifyWhatsAppSignature(rawBody, signature, appSecret)) {
    console.warn('[whatsapp] firma X-Hub-Signature-256 inválida')
    return new NextResponse('Forbidden', { status: 403 })
  }

  let body: unknown = null
  try {
    body = rawBody ? JSON.parse(rawBody) : null
  } catch {
    body = null
  }

  // ACK 200 a Meta; procesar después con after() para no cortar Gemini/WA.
  after(async () => {
    try {
      await ensureSiteSeed()
      await handleWhatsAppWebhookBody(body)
    } catch (err) {
      console.error('[whatsapp] webhook error', err)
    }
  })
  return new NextResponse(null, { status: 200 })
}
