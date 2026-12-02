import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth-guards'

export default async function AgenteIndexPage() {
  await requireRole('ADMIN')
  redirect('/agente/contexto')
}
