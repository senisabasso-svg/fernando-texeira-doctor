import { buildUserPromptWithContext, systemPromptForChannel } from '../clinic/clinicContext.js'
import { retrieveKnowledgeContext } from '../clinic/knowledgeStore.js'
import { env } from '../env.js'

export type ChatMessage = {
  role: 'user' | 'model'
  text: string
}

export type ImageInput = {
  mimeType: string
  base64: string
}

const TEXT_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
] as const

/** Modelos con visión más confiables primero */
const VISION_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
] as const

const REQUEST_TIMEOUT_MS = 18_000
const VISION_TIMEOUT_MS = 28_000
const RETRIES_PER_MODEL = 2

export const DEV_ERROR =
  'El agente está en desarrollo — volvé a intentar en unos momentos.'

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } }

type GeminiContent = { role?: string; parts: GeminiPart[] }
type GeminiResponse = {
  error?: { message?: string }
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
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
  timeoutMs: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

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
  image?: ImageInput
}): Promise<string> {
  const channel = input.channel ?? 'web'
  const contents: GeminiContent[] = input.history
    .filter((m) => m.text.trim())
    .map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }))

  const queryForKnowledge = input.userText.trim() || 'foto odontológica enviada por el paciente'
  const retrieved = await retrieveKnowledgeContext(queryForKnowledge, channel)

  const textPrompt = buildUserPromptWithContext(
    input.image
      ? [
          input.userText.trim() || '(El paciente envió una foto sin texto)',
          '',
          'Hay una imagen adjunta. Observala y respondé según las reglas de fotos del consultorio.',
        ].join('\n')
      : input.userText,
    retrieved,
  )

  const userParts: GeminiPart[] = []
  if (input.image) {
    userParts.push({
      inline_data: {
        mime_type: input.image.mimeType,
        data: input.image.base64,
      },
    })
  }
  userParts.push({ text: textPrompt })

  contents.push({
    role: 'user',
    parts: userParts,
  })

  const models = input.image ? VISION_MODELS : TEXT_MODELS
  const timeoutMs = input.image ? VISION_TIMEOUT_MS : REQUEST_TIMEOUT_MS

  for (const model of models) {
    for (let attempt = 0; attempt < RETRIES_PER_MODEL; attempt++) {
      const result = await callModel(model, contents, channel, timeoutMs)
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
