import { buildUserPromptWithContext, systemPromptForChannel } from '../clinic/clinicContext.js'
import { retrieveKnowledgeContext } from '../clinic/knowledgeChunks.js'
import { env } from '../env.js'

export type ChatMessage = {
  role: 'user' | 'model'
  text: string
}

const MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
] as const

const REQUEST_TIMEOUT_MS = 18_000
const RETRIES_PER_MODEL = 2

export const DEV_ERROR =
  'El agente está en desarrollo — volvé a intentar en unos momentos.'

type GeminiPart = { text?: string }
type GeminiContent = { role?: string; parts: GeminiPart[] }
type GeminiResponse = {
  error?: { message?: string }
  candidates?: Array<{ content?: { parts?: GeminiPart[] } }>
}

function getApiKey(): string {
  if (!env.geminiApiKey) throw new Error(DEV_ERROR)
  return env.geminiApiKey
}

function isBusy(status: number, message: string): boolean {
  return (
    status === 503 ||
    status === 429 ||
    /high demand|overloaded|try again later|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(message)
  )
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function callModel(
  model: string,
  contents: GeminiContent[],
  channel: 'web' | 'whatsapp',
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': getApiKey(),
        },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemPromptForChannel(channel) }],
          },
          contents,
        }),
      },
    )

    const data = (await response.json()) as GeminiResponse
    const message = data.error?.message || `Error de Gemini (${response.status})`

    if (!response.ok) {
      return { ok: false, status: response.status, message }
    }

    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim()

    if (!text) {
      return { ok: false, status: 500, message: 'Gemini no devolvió una respuesta.' }
    }

    return { ok: true, text }
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError'
    return {
      ok: false,
      status: aborted ? 503 : 0,
      message: aborted ? 'Timeout / modelo saturado' : String(err),
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function generateClinicReply(input: {
  history: ChatMessage[]
  userText: string
  channel?: 'web' | 'whatsapp'
}): Promise<string> {
  const channel = input.channel ?? 'web'
  const contents: GeminiContent[] = input.history
    .filter((m) => m.text.trim())
    .map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }))

  const retrieved = retrieveKnowledgeContext(input.userText)
  contents.push({
    role: 'user',
    parts: [{ text: buildUserPromptWithContext(input.userText, retrieved) }],
  })

  for (const model of MODELS) {
    for (let attempt = 0; attempt < RETRIES_PER_MODEL; attempt++) {
      const result = await callModel(model, contents, channel)
      if (result.ok) return result.text

      if (isBusy(result.status, result.message) || result.status === 404 || result.status === 0) {
        await sleep(500 * (attempt + 1))
        continue
      }
      break
    }
  }

  throw new Error(DEV_ERROR)
}

export function hasGeminiKey() {
  return Boolean(env.geminiApiKey)
}
