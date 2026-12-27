import { clampScores, vi } from '@chot/shared'
import { z } from 'zod'
import type { PitchContext, PitchJudgement, TouristBrain } from './brain'
import { amountsIn, moneyIn } from './price'
import { pitchPrompt, systemPrompt } from './prompts'

export interface AiConfig {
  baseUrl: string
  apiKey: string
  model: string
}

export interface AiOptions {
  fetch?: typeof fetch
  /** For `npm run tune`: called after every HTTP response. */
  onResponse?: (response: Response, ms: number) => void
}

/** For both attempts together. */
const TIMEOUT_MS = 8000
const MAX_REPLY_WORDS = 30
/** Wait out a per-minute limit if it clears this soon. Longer waits get a scripted reply. */
const MAX_RATE_WAIT_MS = 4000

const judgementSchema = z.object({
  reply: z.string().trim().min(1),
  emotion: z.enum(['happy', 'amused', 'confused', 'annoyed', 'shocked', 'bored']),
  clarity: z.number(),
  politeness: z.number(),
  persuasion: z.number(),
  personaFit: z.number(),
  offerPrice: z.number().nonnegative().nullable(),
  tip: z.object({ better: z.string(), whyVi: z.string() }),
})

const { $schema: _, ...jsonSchema } = z.toJSONSchema(judgementSchema)

export class AiHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    /** How long the provider asks us to wait, if it says. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(`AI provider answered ${status}: ${message}`)
  }
}

/** Drops whole sentences from the end until the reply is short enough to say. */
function shorten(reply: string): string {
  const sentences = reply.match(/[^.!?]+[.!?]+["']?\s*|[^.!?]+$/g) ?? [reply]
  while (sentences.length > 1 && sentences.join('').split(/\s+/).length > MAX_REPLY_WORDS) {
    sentences.pop()
  }
  return sentences.join('').trim()
}

const plainWords = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** True if the reply contains the whole pitch, word for word. Very short pitches may be quoted. */
function parrots(reply: string, transcript: string): boolean {
  const pitch = plainWords(transcript)
  return pitch.length >= 5 && ` ${plainWords(reply).join(' ')} `.includes(` ${pitch.join(' ')} `)
}

/** Checks the model's answer. Throws with a reason the model can act on. */
export function parseJudgement(content: string, context: PitchContext): PitchJudgement {
  const answer = judgementSchema.parse(JSON.parse(content))
  const reply = shorten(answer.reply).replace(/\bpho\b/gi, vi.pho)

  // The tourist may only quote offers that were really made.
  const { players, history, transcript } = context
  const said = [transcript, ...history.filter((h) => h.speaker !== 'tourist').map((h) => h.text)]
  const real = new Set([
    players.A.price,
    players.B.price,
    answer.offerPrice,
    ...said.flatMap(amountsIn),
  ])
  for (const amount of moneyIn(reply)) {
    if (!real.has(amount)) throw new Error(`nobody offered $${amount}, so do not say it`)
  }

  if (parrots(reply, transcript)) throw new Error('do not repeat the pitch back')

  return { ...answer, ...clampScores(answer), reply }
}

export function createAiBrain(config: AiConfig, options: AiOptions = {}): TouristBrain {
  const request = options.fetch ?? fetch
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
  /** Turned off for good if this provider or model rejects the optional settings. */
  let useExtras = true

  async function complete(messages: object[], signal: AbortSignal): Promise<string> {
    const started = Date.now()
    const response = await request(url, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        ...(useExtras
          ? {
              reasoning_effort: 'low',
              max_completion_tokens: 700,
              response_format: {
                type: 'json_schema',
                json_schema: { name: 'judgement', strict: true, schema: jsonSchema },
              },
            }
          : { response_format: { type: 'json_object' } }),
      }),
    })
    const body = await response.text()
    options.onResponse?.(response, Date.now() - started)
    if (!response.ok) {
      let error: { code?: string; message?: string } = {}
      try {
        error = JSON.parse(body).error ?? {}
      } catch {
        // Not JSON. The status is enough.
      }
      const retryAfter = Number(response.headers.get('retry-after') ?? NaN)
      throw new AiHttpError(
        response.status,
        error.code,
        error.message ?? 'no details',
        Number.isNaN(retryAfter) ? null : retryAfter * 1000,
      )
    }
    return String(JSON.parse(body).choices?.[0]?.message?.content ?? '')
  }

  return {
    isMock: false,
    async judge(context) {
      const signal = AbortSignal.timeout(TIMEOUT_MS)
      const messages = [
        { role: 'system', content: systemPrompt(context) },
        { role: 'user', content: pitchPrompt(context) },
      ]
      try {
        return parseJudgement(await complete(messages, signal), context)
      } catch (error) {
        if (signal.aborted) throw error
        if (error instanceof AiHttpError) {
          const { status, retryAfterMs } = error
          if (status === 429 && retryAfterMs !== null && retryAfterMs <= MAX_RATE_WAIT_MS) {
            await new Promise((resolve) => setTimeout(resolve, retryAfterMs))
          } else if ([401, 402, 403, 404, 429].includes(status)) {
            // A bad key or a used-up quota will not fix itself in a few seconds.
            throw error
          }
          if (error.status === 400 && error.code !== 'json_validate_failed') useExtras = false
        } else {
          const reason = error instanceof z.ZodError ? z.prettifyError(error) : String(error)
          messages.push({
            role: 'user',
            content: `Your last answer was rejected: ${reason}. Answer the same pitch again with valid JSON.`,
          })
        }
        console.warn('AI answer rejected, trying once more:', error instanceof Error ? error.message : error)
        return parseJudgement(await complete(messages, signal), context)
      }
    },
  }
}

/** Null when any setting is missing, which means the mock tourist. */
export function readAiConfig(env: NodeJS.ProcessEnv): AiConfig | null {
  const baseUrl = env.LLM_BASE_URL?.trim()
  const apiKey = env.LLM_API_KEY?.trim()
  const model = env.LLM_MODEL?.trim()
  if (baseUrl && apiKey && model) return { baseUrl, apiKey, model }
  if (baseUrl || apiKey || model) {
    console.warn('Using the mock tourist: set all of LLM_BASE_URL, LLM_API_KEY and LLM_MODEL.')
  }
  return null
}
