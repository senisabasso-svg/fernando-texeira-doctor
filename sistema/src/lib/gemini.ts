import { buildUserPromptWithContext, systemPromptForChannel } from '@/clinic/clinicContext'
import { retrieveKnowledgeContext } from '@/clinic/knowledgeStore'
import { siteEnv } from '@/lib/site-env'
import { clinicClockContext } from '@/lib/tz'
import {
  type AgentToolMode,
  executeAgentTool,
  getToolDeclarations,
  toolHadSideEffect,
} from '@/lib/agent-tools'
import { listAppointmentsForPhone } from '@/lib/agent-clinic'
import { sanitizeAgentReply } from '@/lib/agent-sanitize'

export type ChatMessage = {
  role: 'user' | 'model'
  text: string
}

export type ImageInput = {
  mimeType: string
  base64: string
}

/** Audio (p. ej. nota de voz WhatsApp) — mismo formato inline que imagen. */
export type AudioInput = {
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

const VISION_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
] as const

/** Modelos con buen soporte de audio (nota de voz WhatsApp → texto). */
const AUDIO_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
] as const

const REQUEST_TIMEOUT_MS = 28_000
const VISION_TIMEOUT_MS = 35_000
const AUDIO_TIMEOUT_MS = 40_000
const RETRIES_PER_MODEL = 2
const MAX_TOOL_ROUNDS = 6

export const DEV_ERROR =
  'El agente está en desarrollo — volvé a intentar en unos momentos.'

/** Tras mutar agenda/ficha: no inventar otro book; pedir revisión. */
export const SIDE_EFFECT_RECOVERY_ERROR =
  'Tuve un problema al armar la confirmación. Si pediste un turno, puede que ya haya quedado anotado: escribime “¿qué turno tengo?” y lo revisamos.'

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: string; data: string } }
  | { functionCall: { name: string; args?: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } }

type GeminiContent = { role?: string; parts: GeminiPart[] }

type GeminiResponse = {
  error?: { message?: string }
  candidates?: Array<{
    content?: { parts?: Array<Record<string, unknown>> }
    finishReason?: string
  }>
}

function getApiKey(): string {
  if (!siteEnv.geminiApiKey) throw new Error(DEV_ERROR)
  return siteEnv.geminiApiKey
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

function extractParts(data: GeminiResponse): Array<Record<string, unknown>> {
  return data.candidates?.[0]?.content?.parts ?? []
}

function textFromParts(parts: Array<Record<string, unknown>>): string {
  return parts
    .map((p) => (typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim()
}

function functionCallsFromParts(parts: Array<Record<string, unknown>>) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  for (const p of parts) {
    const fc = p.functionCall as { name?: string; args?: Record<string, unknown> } | undefined
    if (fc?.name) {
      calls.push({ name: fc.name, args: fc.args ?? {} })
    }
  }
  return calls
}

async function callModel(input: {
  model: string
  contents: GeminiContent[]
  channel: 'web' | 'whatsapp' | 'admin'
  timeoutMs: number
  tools?: ReturnType<typeof getToolDeclarations>
  skipSystemInstruction?: boolean
}): Promise<
  | { ok: true; text: string; functionCalls: Array<{ name: string; args: Record<string, unknown> }>; rawParts: Array<Record<string, unknown>> }
  | { ok: false; status: number; message: string }
> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), input.timeoutMs)

  try {
    const body: Record<string, unknown> = {
      contents: input.contents,
    }
    if (!input.skipSystemInstruction) {
      body.system_instruction = {
        parts: [{ text: systemPromptForChannel(input.channel) }],
      }
    }
    // WhatsApp: breve pero con margen para tool-calling + respuesta útil
    if (input.channel === 'whatsapp' && !input.skipSystemInstruction) {
      body.generationConfig = {
        maxOutputTokens: 280,
        temperature: 0.35,
      }
    }
    if (input.tools?.length) {
      body.tools = [{ function_declarations: input.tools }]
      body.tool_config = { function_calling_config: { mode: 'AUTO' } }
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${input.model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': getApiKey(),
        },
        signal: controller.signal,
        body: JSON.stringify(body),
      },
    )

    const data = (await response.json()) as GeminiResponse
    const message = data.error?.message || `Error de Gemini (${response.status})`

    if (!response.ok) {
      return { ok: false, status: response.status, message }
    }

    const rawParts = extractParts(data)
    const functionCalls = functionCallsFromParts(rawParts)
    const text = textFromParts(rawParts)

    if (!text && !functionCalls.length) {
      return { ok: false, status: 500, message: 'Gemini no devolvió una respuesta.' }
    }

    return { ok: true, text, functionCalls, rawParts }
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

/**
 * Transcribe una nota de voz (p. ej. WhatsApp ogg/opus) a texto español.
 * Se hace en un paso aparte: el agente de turnos trabaja mejor con texto.
 */
export async function transcribeAudio(audio: AudioInput): Promise<string> {
  getApiKey()
  const contents: GeminiContent[] = [
    {
      role: 'user',
      parts: [
        {
          inline_data: {
            mime_type: audio.mimeType,
            data: audio.base64,
          },
        },
        {
          text: [
            'Transcribí este audio de WhatsApp al español rioplatense.',
            'Devolvé SOLO la transcripción literal del habla, sin comillas ni comentarios.',
            'Si no se entiende nada, devolvé exactamente: [inaudible]',
          ].join(' '),
        },
      ],
    },
  ]

  for (const model of AUDIO_MODELS) {
    for (let attempt = 0; attempt < RETRIES_PER_MODEL; attempt++) {
      const result = await callModel({
        model,
        contents,
        channel: 'whatsapp',
        timeoutMs: AUDIO_TIMEOUT_MS,
        // Sin tools ni system clinic: solo STT
        skipSystemInstruction: true,
      })
      if (!result.ok) {
        const retryable =
          isBusy(result.status, result.message) || result.status === 404 || result.status === 0
        console.warn(
          `[gemini] transcribe fail model=${model} attempt=${attempt} status=${result.status} ${result.message}`,
        )
        if (retryable && attempt < RETRIES_PER_MODEL - 1) {
          await sleep(400 * (attempt + 1))
          continue
        }
        break
      }
      const text = result.text.trim()
      if (!text || /^\[inaudible\]$/i.test(text)) {
        throw new Error('No se entendió el audio')
      }
      console.log(`[gemini] transcribe ok model=${model} chars=${text.length}`)
      return text
    }
  }
  throw new Error(DEV_ERROR)
}

export { sanitizeAgentReply } from '@/lib/agent-sanitize'

export async function generateClinicReply(input: {
  history: ChatMessage[]
  userText: string
  channel?: 'web' | 'whatsapp' | 'admin'
  image?: ImageInput
  audio?: AudioInput
  contactPhone?: string | null
  /** Sesión web/WA para bind sessionId→phone y audit de cancel. */
  sessionId?: string | null
  toolMode?: AgentToolMode
  /** Correlación logs tools/auth (web lo setea en /api/chat). */
  correlationId?: string | null
}): Promise<string> {
  const channel = input.channel ?? 'web'
  const toolMode: AgentToolMode = input.toolMode ?? (channel === 'admin' ? 'admin' : 'public')
  const tools = getToolDeclarations(toolMode)
  const hasMedia = Boolean(input.image || input.audio)
  const correlationId = input.correlationId?.trim() || null

  const contents: GeminiContent[] = input.history
    .filter((m) => m.text.trim())
    .map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }))

  const queryForKnowledge =
    input.userText.trim() ||
    (input.audio
      ? 'nota de voz del paciente por WhatsApp'
      : 'foto odontológica enviada por el paciente')

  // Preguntas de turno/nombre: el knowledge mete ruido (“evaluación sin costo”) y descarrila.
  const skipKnowledge =
    channel === 'whatsapp' &&
    /\b(turno|turnos|agend|nombre|apellido|qued[oó]|mañana|hoy|horario|hora|cuando|quién|quien)\b/i.test(
      queryForKnowledge,
    )

  const retrieved =
    channel === 'admin'
      ? 'Modo asistente interno del consultorio. Usá las herramientas para consultar datos reales.'
      : skipKnowledge
        ? '(Sin notas de knowledge: preguntá por agenda/ficha; usá los datos del teléfono y tools.)'
        : await retrieveKnowledgeContext(queryForKnowledge, channel === 'whatsapp' ? 'whatsapp' : 'web')

  let phoneAgendaBlock: string | null = null
  if (channel === 'whatsapp' && input.contactPhone) {
    try {
      const agenda = await listAppointmentsForPhone(input.contactPhone)
      const patientLines =
        agenda.patients.length === 0
          ? ['- Sin ficha asociada a este teléfono.']
          : agenda.patients.map((p) => `- Paciente id=${p.id}: ${p.name}`)
      const apptLines =
        agenda.appointments.length === 0
          ? ['- Sin turnos futuros.']
          : agenda.appointments.map(
              (a) =>
                `- Turno #${a.id}: ${a.date} ${a.startTime}-${a.endTime} a nombre de ${a.patientName} (${a.status})${a.title ? ` · ${a.title}` : ''}`,
            )
      phoneAgendaBlock = [
        'DATOS YA RESUELTOS DE ESTE WHATSAPP (usá esto YA; no gotees info de a poco):',
        'Pacientes:',
        ...patientLines,
        'Próximos turnos:',
        ...apptLines,
        'Si preguntan nombre/turno/horario: respondé completo en UN mensaje (nombre + apellido si está, día y hora).',
      ].join('\n')
    } catch (err) {
      console.warn('[gemini] prefetch listAppointmentsForPhone failed', err)
    }
  }

  const clock = clinicClockContext()
  const metaLines = [
    `AHORA EN SALTO (${clock.timezone}): ${clock.nowLabel}`,
    `Fecha ISO de hoy: ${clock.todayIso} | Hora actual: ${clock.timeNow}`,
    'Usá SOLO esta fecha/hora para “hoy/mañana”. No inventes el día de la semana.',
    input.contactPhone ? `Teléfono del contacto (WhatsApp): ${input.contactPhone}` : null,
    phoneAgendaBlock,
    channel === 'admin' ? 'Sos el asistente interno del staff. Respondé con datos reales vía tools.' : null,
  ].filter(Boolean)

  let userFacingText = input.userText
  if (input.image) {
    userFacingText = [
      input.userText.trim() || '(El paciente envió una foto sin texto)',
      '',
      'Hay una imagen adjunta. Observala y respondé según las reglas de fotos del consultorio.',
    ].join('\n')
  } else if (input.audio) {
    userFacingText = [
      input.userText.trim() || '(El paciente envió una nota de voz)',
      '',
      'Hay un audio adjunto. Escuchalo / transcribilo y respondé como si hubiera escrito ese mensaje.',
      'Si no se entiende bien, pedí que lo repita por texto o con otro audio más claro.',
      'Si pide turno, confirmá datos (nombre, fecha, hora, motivo) antes de agendar.',
    ].join('\n')
  }

  const textPrompt = [
    metaLines.length ? metaLines.join('\n') + '\n' : '',
    buildUserPromptWithContext(userFacingText, retrieved, {
      ultraBrief: channel === 'whatsapp',
    }),
  ]
    .filter(Boolean)
    .join('\n')

  const userParts: GeminiPart[] = []
  if (input.image) {
    userParts.push({
      inline_data: {
        mime_type: input.image.mimeType,
        data: input.image.base64,
      },
    })
  }
  if (input.audio) {
    userParts.push({
      inline_data: {
        mime_type: input.audio.mimeType,
        data: input.audio.base64,
      },
    })
  }
  userParts.push({ text: textPrompt })

  contents.push({
    role: 'user',
    parts: userParts,
  })

  const models = hasMedia ? VISION_MODELS : TEXT_MODELS
  const timeoutMs = hasMedia ? VISION_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  let hadSideEffect = false

  for (const model of models) {
    // Tras mutar DB no arrancar otro modelo con historial virgen (doble book/cancel).
    if (hadSideEffect) {
      console.warn(`[gemini] skip fallback model=${model}: already ran a mutating tool`)
      break
    }

    const attemptContents = contents.map((c) => ({ ...c, parts: [...c.parts] }))

    for (let attempt = 0; attempt < RETRIES_PER_MODEL; attempt++) {
      let roundOk = false

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const result = await callModel({
          model,
          contents: attemptContents,
          channel,
          timeoutMs,
          tools,
        })

        if (!result.ok) {
          const retryable =
            isBusy(result.status, result.message) || result.status === 404 || result.status === 0
          if (retryable) {
            await sleep(500 * (attempt + 1))
            if (hadSideEffect) {
              // Misma conversación con functionResponses: no tirar el historial de tools.
              console.warn(
                `[gemini] busy after side-effect model=${model} round=${round}; retry same contents`,
              )
              continue
            }
            break
          }
          console.error(`[gemini] ${model} error`, result.status, result.message)
          roundOk = false
          break
        }

        roundOk = true

        if (result.functionCalls.length) {
          console.log(
            `[gemini] tools=${result.functionCalls.map((c) => c.name).join(',')} model=${model}`,
          )
          attemptContents.push({
            role: 'model',
            parts: result.rawParts as GeminiPart[],
          })

          const responseParts: GeminiPart[] = []
          for (const call of result.functionCalls) {
            const toolResult = await executeAgentTool(
              call.name,
              call.args,
              {
                contactPhone: input.contactPhone,
                lastUserText: input.userText,
                sessionId: input.sessionId,
                channel,
                correlationId,
              },
              toolMode,
            )
            if (toolHadSideEffect(call.name, toolResult)) {
              hadSideEffect = true
              console.log(
                `[gemini] side-effect recorded from tool=${call.name} corr=${correlationId || '-'}`,
              )
            }
            const code =
              typeof toolResult === 'object' &&
              toolResult &&
              'code' in (toolResult as object)
                ? String((toolResult as { code?: unknown }).code ?? '')
                : ''
            console.log(
              `[gemini] tool ${call.name} corr=${correlationId || '-'} ->`,
              typeof toolResult === 'object' && toolResult && 'ok' in (toolResult as object)
                ? `ok=${(toolResult as { ok?: boolean }).ok}${code ? ` code=${code}` : ''}`
                : 'data',
            )
            responseParts.push({
              functionResponse: {
                name: call.name,
                response:
                  toolResult && typeof toolResult === 'object'
                    ? (toolResult as Record<string, unknown>)
                    : { result: toolResult },
              },
            })
          }
          attemptContents.push({ role: 'user', parts: responseParts })
          continue
        }

        if (result.text) return sanitizeAgentReply(result.text, channel)
      }

      if (!roundOk) {
        if (hadSideEffect) break
        continue
      }
      break
    }

    if (hadSideEffect) break
  }

  if (hadSideEffect) throw new Error(SIDE_EFFECT_RECOVERY_ERROR)
  throw new Error(DEV_ERROR)
}

export function hasGeminiKey() {
  return Boolean(siteEnv.geminiApiKey)
}
