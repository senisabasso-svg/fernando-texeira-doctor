import NextAuth from 'next-auth'
import { NextResponse } from 'next/server'
import { authConfig } from '@/lib/auth.config'

const { auth } = NextAuth(authConfig)

export default auth((req) => {
  const isLoggedIn = Boolean(req.auth)
  const isLogin = req.nextUrl.pathname.startsWith('/login')

  if (!isLoggedIn && !isLogin) {
    const url = new URL('/login', req.nextUrl.origin)
    url.searchParams.set('callbackUrl', req.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  if (isLoggedIn && isLogin) {
    return NextResponse.redirect(new URL('/', req.nextUrl.origin))
  }

  return NextResponse.next()
})

export const config = {
  // APIs públicas (chat/WA/assets), /health (Railway) y NextAuth quedan fuera del guard.
  matcher: [
    '/((?!api/|health|_next/static|_next/image|favicon.ico|uploads|.*\\.png$|.*\\.jpg$|.*\\.jpeg$|.*\\.webp$|.*\\.svg$).*)',
  ],
}
