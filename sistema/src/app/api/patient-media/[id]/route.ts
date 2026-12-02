import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getPatientMediaBinary } from '@/lib/patient-media'
import { canAccessClinical } from '@/lib/roles'

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user?.id || !canAccessClinical(session.user.role) || session.user.role === 'LAB') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id } = await ctx.params
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 })

  const row = await getPatientMediaBinary(id)
  if (!row) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const body = Buffer.from(row.data)
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': row.mimeType || 'application/octet-stream',
      'Content-Length': String(body.byteLength),
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': `inline; filename="foto-${row.id}"`,
    },
  })
}
