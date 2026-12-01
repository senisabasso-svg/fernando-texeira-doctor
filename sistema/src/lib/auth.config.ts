import type { NextAuthConfig } from 'next-auth'
import type { Role } from '@prisma/client'

declare module 'next-auth' {
  interface User {
    role: Role
    name: string
  }
  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: Role
    }
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    id: string
    role: Role
    name: string
  }
}

export const authConfig = {
  trustHost: true,
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user)
      const isLogin = request.nextUrl.pathname.startsWith('/login')
      if (isLogin) return true
      return isLoggedIn
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id!
        token.role = user.role
        token.name = user.name
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id
        session.user.email = token.email!
        session.user.name = token.name
        session.user.role = token.role
      }
      return session
    },
  },
} satisfies NextAuthConfig
