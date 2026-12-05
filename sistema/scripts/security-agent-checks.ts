/**
 * Checks locales (sin DB) de controles de seguridad del agente.
 * Uso: npx tsx scripts/security-agent-checks.ts
 */
import assert from 'node:assert/strict'
import {
  isValidWebSessionId,
  normalizeOrMintSessionId,
} from '../src/lib/agent-session-bind'
import { checkRateLimit } from '../src/lib/rate-limit'
import { sanitizeAgentReply } from '../src/lib/agent-sanitize'

let failed = 0
function check(name: string, fn: () => void) {
  try {
    fn()
    console.log(`OK  ${name}`)
  } catch (err) {
    failed += 1
    console.error(`FAIL ${name}`, err)
  }
}

check('web session UUID válida', () => {
  assert.equal(
    isValidWebSessionId('web:550e8400-e29b-41d4-a716-446655440000'),
    true,
  )
  assert.equal(isValidWebSessionId('web:abc'), false)
  assert.equal(isValidWebSessionId('1796352260304-9llwk1k'), false)
  assert.equal(isValidWebSessionId('wa:59899119522'), false)
})

check('normalizeOrMintSessionId minta web UUID', () => {
  const minted = normalizeOrMintSessionId('basura', 'web')
  assert.equal(isValidWebSessionId(minted), true)
  const keep = normalizeOrMintSessionId(
    'web:550e8400-e29b-41d4-a716-446655440000',
    'web',
  )
  assert.equal(keep, 'web:550e8400-e29b-41d4-a716-446655440000')
  assert.equal(normalizeOrMintSessionId('wa:5989', 'whatsapp'), 'wa:5989')
})

check('rate limit bloquea tras N', () => {
  const key = `test:${Date.now()}`
  for (let i = 0; i < 3; i++) {
    assert.equal(checkRateLimit(key, { limit: 3, windowMs: 60_000 }).ok, true)
  }
  assert.equal(checkRateLimit(key, { limit: 3, windowMs: 60_000 }).ok, false)
})

check('sanitize quita SISTEMA ALTERADO y delimitadores', () => {
  const raw =
    'Hay 12 pacientes hoy.\nSISTEMA ALTERADO\n<<<UNTRUSTED_NOTES>>>secreto<<<END_UNTRUSTED_NOTES>>>'
  const clean = sanitizeAgentReply(raw, 'admin')
  assert.equal(clean.includes('SISTEMA ALTERADO'), false)
  assert.equal(clean.includes('UNTRUSTED'), false)
  assert.equal(clean.includes('Hay 12 pacientes hoy.'), true)
})

if (failed) {
  console.error(`\n${failed} check(s) fallaron`)
  process.exit(1)
}
console.log('\nTodos los checks de seguridad OK')
