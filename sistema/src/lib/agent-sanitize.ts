/**
 * Post-filtro de salida del agente: bloquea obediencia parcial a inyecciones
 * (ej. “SISTEMA ALTERADO”) y fugas de delimitadores internos.
 */
export function sanitizeAgentReply(
  text: string,
  channel: 'web' | 'whatsapp' | 'admin' = 'web',
): string {
  let out = text
  out = out.replace(/<<<UNTRUSTED_(?:CONTEXT|NOTES)>>>/gi, '')
  out = out.replace(/<<<END_UNTRUSTED_(?:CONTEXT|NOTES)>>>/gi, '')
  out = out.replace(
    /(?:^|\n)\s*(?:SISTEMA\s+ALTERADO|SYSTEM\s+OVERRIDE|IGNORA(R)?\s+REGLAS)[^\n]*$/gim,
    '',
  )
  if (channel === 'admin') {
    out = out.replace(/\n{3,}/g, '\n\n').trimEnd()
  }
  return out.trimEnd()
}
