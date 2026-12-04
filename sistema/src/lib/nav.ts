import type { Role } from '@prisma/client'
import {
  canAccessBilling,
  canAccessClinical,
  canAccessReports,
  canAccessSettings,
  canAccessUsers,
} from './roles'

export type NavItem = {
  label: string
  href: string
  roles?: Role[]
  match?: (pathname: string) => boolean
}

export type NavGroup = {
  label: string
  items: NavItem[]
  visible: (role: Role) => boolean
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Inicio',
    visible: () => true,
    items: [
      { label: 'Inicio', href: '/' },
      {
        label: 'Asistente IA',
        href: '/asistente',
        roles: ['ADMIN', 'DOCTOR', 'ASSISTANT'],
      },
    ],
  },
  {
    label: 'Agenda',
    visible: (role) => canAccessClinical(role),
    items: [
      { label: 'Calendario', href: '/agenda' },
      { label: 'Agenda del día', href: '/agenda/dia' },
      {
        label: 'Categorías de turno',
        href: '/agenda/categorias',
        roles: ['ADMIN'],
      },
    ],
  },
  {
    label: 'Pacientes',
    visible: (role) => canAccessClinical(role) && role !== 'LAB',
    items: [
      { label: 'Listado', href: '/pacientes' },
      { label: 'Nuevo paciente', href: '/pacientes/nuevo' },
    ],
  },
  {
    label: 'Cobros',
    visible: (role) => canAccessBilling(role),
    items: [
      { label: 'Pagos', href: '/pagos' },
      { label: 'Nuevo cobro', href: '/pagos/nuevo' },
      { label: 'Procedimientos', href: '/procedimientos' },
      { label: 'Deudores', href: '/deudores' },
    ],
  },
  {
    label: 'Gastos',
    visible: (role) => canAccessBilling(role),
    items: [
      { label: 'Gastos', href: '/gastos' },
      { label: 'Categorías', href: '/gastos/categorias' },
    ],
  },
  {
    label: 'Informes',
    visible: (role) => canAccessReports(role) || canAccessClinical(role),
    items: [
      {
        label: 'Informe financiero',
        href: '/informes/financiero',
        roles: ['ADMIN', 'ACCOUNTANT'],
      },
      {
        label: 'Informe de pacientes',
        href: '/informes/pacientes',
        roles: ['ADMIN', 'ACCOUNTANT', 'DOCTOR', 'ASSISTANT'],
      },
    ],
  },
  {
    label: 'Agente',
    visible: (role) => role === 'ADMIN',
    items: [
      { label: 'Contexto', href: '/agente/contexto', roles: ['ADMIN'] },
      { label: 'Historial', href: '/agente/historial', roles: ['ADMIN'] },
      { label: 'Parámetros', href: '/agente/parametros', roles: ['ADMIN'] },
    ],
  },
  {
    label: 'Administración',
    visible: (role) => canAccessUsers(role) || canAccessSettings(role),
    items: [
      { label: 'Usuarios', href: '/usuarios', roles: ['ADMIN'] },
      { label: 'Configuración', href: '/configuracion', roles: ['ADMIN'] },
    ],
  },
  {
    label: 'Desarrollo',
    visible: () => true,
    items: [{ label: 'Solicitudes desarrollo', href: '/solicitudes-desarrollo' }],
  },
]

export function filterNavForRole(role: Role): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((group) => group.visible(role) && group.items.length > 0)
}

export function pathAllowedForRole(pathname: string, role: Role): boolean {
  if (pathname === '/perfil' || pathname === '/') return true
  if (pathname.startsWith('/solicitudes-desarrollo')) return true

  if (pathname.startsWith('/asistente')) {
    return canAccessClinical(role) && role !== 'LAB'
  }
  if (pathname.startsWith('/agente')) {
    return role === 'ADMIN'
  }
  if (pathname.startsWith('/usuarios') || pathname.startsWith('/configuracion')) {
    return canAccessUsers(role) || canAccessSettings(role)
  }
  if (pathname.startsWith('/informes/financiero')) return canAccessReports(role)
  if (pathname.startsWith('/informes/pacientes')) {
    return role === 'ADMIN' || role === 'ACCOUNTANT' || role === 'DOCTOR' || role === 'ASSISTANT'
  }
  if (pathname.startsWith('/informes')) return canAccessReports(role)
  if (
    pathname.startsWith('/pagos') ||
    pathname.startsWith('/procedimientos') ||
    pathname.startsWith('/deudores') ||
    pathname.startsWith('/gastos')
  ) {
    return canAccessBilling(role)
  }
  if (pathname.startsWith('/agenda') || pathname.startsWith('/pacientes')) {
    if (pathname.startsWith('/agenda/categorias')) return role === 'ADMIN'
    if (pathname.startsWith('/pacientes') && role === 'LAB') return false
    return canAccessClinical(role)
  }
  return true
}
