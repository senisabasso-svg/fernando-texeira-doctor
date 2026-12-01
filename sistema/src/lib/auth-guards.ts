import { redirect } from 'next/navigation'
import type { Role } from '@prisma/client'
import { auth } from './auth'
import { pathAllowedForRole } from './nav'

export async function requireSession() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')
  return session
}

export async function requireRole(allowed: Role | Role[]) {
  const session = await requireSession()
  const list = Array.isArray(allowed) ? allowed : [allowed]
  if (!list.includes(session.user.role)) {
    redirect('/?error=sin-permiso')
  }
  return session
}

export async function requirePathAccess(pathname: string) {
  const session = await requireSession()
  if (!pathAllowedForRole(pathname, session.user.role)) {
    redirect('/?error=sin-permiso')
  }
  return session
}
