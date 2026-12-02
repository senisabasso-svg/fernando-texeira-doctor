import type { Role } from '@prisma/client'

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  DOCTOR: 'Doctor',
  ASSISTANT: 'Asistente',
  ACCOUNTANT: 'Contador',
  LAB: 'Laboratorio',
}

export function canAccessUsers(role: Role) {
  return role === 'ADMIN'
}

export function canAccessReports(role: Role) {
  return role === 'ADMIN' || role === 'ACCOUNTANT'
}

/** Informes clínicos de pacientes (rankings de turnos/deuda). */
export function canAccessPatientReports(role: Role) {
  return role === 'ADMIN' || role === 'ACCOUNTANT' || role === 'DOCTOR' || role === 'ASSISTANT'
}

export function canAccessSettings(role: Role) {
  return role === 'ADMIN'
}

export function canAccessClinical(role: Role) {
  return role === 'ADMIN' || role === 'DOCTOR' || role === 'ASSISTANT' || role === 'LAB'
}

export function canAccessBilling(role: Role) {
  return role === 'ADMIN' || role === 'DOCTOR' || role === 'ASSISTANT' || role === 'ACCOUNTANT'
}
