import { after, NextResponse } from 'next/server'
import { ensureSiteSeed } from '@/lib/site-seed'
import { handleWhatsAppWebhookBody, verifyWhatsAppWebhook } from '@/lib/whatsapp'

export async function GET(req: Request) {
  const challenge = verifyWhatsAppWebhook(new URL(req.url))
  if (challenge != null) {
    return new NextResponse(challenge, { status: 200 })
  }
  return new NextResponse('Forbidden', { status: 403 })
}

export async function POST(req: Request) {
  // ACK inmediato (requisito Meta); procesar después con after() para no cortar Gemini/WA.
  const body = await req.json().catch(() => null)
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
