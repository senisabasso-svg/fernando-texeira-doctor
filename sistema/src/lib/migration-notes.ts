/** Oculta metadatos de migración Fertex / import (BUG-30). */
export function stripMigrationNotes(notes?: string | null): string | null {
  if (!notes?.trim()) return null
  const cleaned = notes
    .replace(/\bfertexApptId\s*:\s*\d+/gi, '')
    .replace(/\bfertexPatientId\s*:\s*\d+/gi, '')
    .replace(/\bimportId\s*:\s*\S+/gi, '')
    .replace(/\s*[·|]\s*/g, ' · ')
    .replace(/(?:\s·\s)+/g, ' · ')
    .replace(/^\s·\s|\s·\s$/g, '')
    .trim()
  return cleaned || null
}
