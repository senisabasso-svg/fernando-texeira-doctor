export const CHAT_TOPICS = {
  urgencia: ['dolor', 'hinchaz', 'sangr', 'urgencia', 'infección', 'fiebre', 'trismo', 'disfagia', 'molesta'],
  turnos: ['turno', 'agenda', 'cita', 'reserv'],
  ortodoncia: ['ortodoncia', 'bracket', 'brackets', 'alineador', 'frenos'],
  implantes: ['implante', 'implantes'],
  pagos: ['pago', 'pagos', 'precio', 'costo', 'cosalco', 'mercado pago', 'compra agil', 'compra ágil', 'tarjeta'],
  horarios: ['horario', 'abre', 'cierr', 'lunes', 'martes', 'viernes'],
} as const

/** Clasificación exclusiva: urgencia gana sobre el resto. */
export function classifyChatTopic(question: string, answer: string | null): string {
  if ((answer ?? '').startsWith('[error]')) return 'errores'
  const text = `${question} ${answer ?? ''}`.toLowerCase()
  for (const [key, words] of Object.entries(CHAT_TOPICS)) {
    if (words.some((w) => text.includes(w))) return key
  }
  return 'general'
}
