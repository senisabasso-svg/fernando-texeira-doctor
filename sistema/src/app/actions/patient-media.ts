'use server'

import { requirePathAccess } from '@/lib/auth-guards'
import { listAppointmentMedia, listPatientMedia } from '@/lib/patient-media'

export async function listPatientMediaAction(patientId: number) {
  await requirePathAccess(`/pacientes/${patientId}`)
  return listPatientMedia(patientId)
}

export async function listAppointmentMediaAction(appointmentId: number, patientId: number) {
  await requirePathAccess(`/pacientes/${patientId}`)
  return listAppointmentMedia(appointmentId)
}
