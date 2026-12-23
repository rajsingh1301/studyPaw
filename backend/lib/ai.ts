import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createGroq } from '@ai-sdk/groq'
import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from 'ai'
import { z } from 'zod'

/**
 * The ONLY module that talks to an AI provider. Endpoints call generateJson()
 * with a zod schema; swapping providers later means changing this file only.
 *
 * Free tiers, no credit card. Models are tried in order; one that is busy,
 * rate-limited, out of daily quota or too slow is skipped for the next:
 *   1. Groq            openai/gpt-oss-120b      (GROQ_API_KEY; ~1s answers)
 *   2. Groq            openai/gpt-oss-20b       (same key; separate free limit, fastest)
 *   3. Google Gemini   gemini-3.5-flash-lite    (GEMINI_API_KEY; own free daily quota)
 *   4. Google Gemini   gemini-3.1-flash-lite    (same key; separate free daily quota)
 * Each model has its own free limit, so chaining them adds up. Providers
 * whose key isn't set are skipped.
 * Override the order with AI_MODELS, e.g. "groq:openai/gpt-oss-20b,google:gemini-3.5-flash-lite".
 */

export const DEFAULT_GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']
export const DEFAULT_GOOGLE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']

export class AiRateLimitError extends Error {
  constructor(public retryAfterSeconds?: number) {
    super('AI provider rate limit reached')
  }
}

export class AiInvalidOutputError extends Error {
  constructor(public details: string) {
    super('AI returned output that did not match the expected format')
  }
}

export class AiConfigError extends Error {}

/**
 * How hard the model thinks before answering. The models reason before they
 * reply, and those reasoning tokens count against the free limits. "low" is
 * for quick yes/no calls asked many times (is this window study?).
 */
export type Effort = 'default' | 'low'

/** One raw model call: returns the model's JSON text. Swappable for local mock runs. */
export type ModelCaller = (req: { system: string; prompt: string; schema: z.ZodType; effort?: Effort }) => Promise<string>

/** Provider settings for a low-effort call (each provider reads only its own key). */
const LOW_EFFORT = {
  groq: { reasoningEffort: 'low' },
  google: { thinkingConfig: { thinkingLevel: 'minimal' } }
} as const

/** Longest we wait for one model before moving on to the next. */
const PER_MODEL_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 20_000

interface ModelEntry {
  label: string
  model: LanguageModel
}

/** The configured models, in the order they're tried. */
function modelChain(): ModelEntry[] {
  const groqKey = process.env.GROQ_API_KEY
  const googleKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
  const groq = groqKey ? createGroq({ apiKey: groqKey }) : null
  const google = googleKey ? createGoogleGenerativeAI({ apiKey: googleKey }) : null

  const wanted = process.env.AI_MODELS
    ? process.env.AI_MODELS.split(',').map((s) => s.trim()).filter(Boolean)
    : [...DEFAULT_GROQ_MODELS.map((m) => `groq:${m}`), ...DEFAULT_GOOGLE_MODELS.map((m) => `google:${m}`)]

  const chain: ModelEntry[] = []
  for (const entry of wanted) {
    const [provider, ...rest] = entry.split(':')
    const id = rest.join(':')
    if (provider === 'groq' && groq) chain.push({ label: entry, model: groq(id) })
    if (provider === 'google' && google) chain.push({ label: entry, model: google(id) })
  }
  return chain
}

/** HTTP status from an AI SDK error, looking through retry wrappers. */
function statusOf(err: unknown): number | undefined {
  const seen = new Set<unknown>()
  let e: unknown = err
  while (e && typeof e === 'object' && !seen.has(e)) {
    seen.add(e)
    const status = (e as { statusCode?: number }).statusCode
    if (typeof status === 'number') return status
    e = (e as { lastError?: unknown }).lastError ?? (e as { cause?: unknown }).cause
  }
  return undefined
}

function retryAfterOf(err: unknown): number | undefined {
  const headers = (err as { responseHeaders?: Record<string, string> }).responseHeaders
  const seconds = Number(headers?.['retry-after'])
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined
}

const defaultCaller: ModelCaller = async ({ system, prompt, schema, effort }) => {
  const chain = modelChain()
  if (chain.length === 0) throw new AiConfigError('No AI keys set: add GROQ_API_KEY and/or GEMINI_API_KEY')

  let busy = 0
  let retryAfter: number | undefined
  let lastError: unknown
  for (const { label, model } of chain) {
    try {
      const { output, usage } = await generateText({
        model,
        system,
        prompt,
        output: Output.object({ schema }),
        maxRetries: 0,
        timeout: PER_MODEL_TIMEOUT_MS,
        ...(effort === 'low' ? { providerOptions: LOW_EFFORT } : {})
      })
      // What each call costs, to watch the free limits in the logs.
      console.log(
        `[ai] ${label} ok: in=${usage.inputTokens ?? '?'} out=${usage.outputTokens ?? '?'} ` +
          `reasoning=${usage.outputTokenDetails?.reasoningTokens ?? '?'}${effort === 'low' ? ' (low effort)' : ''}`
      )
      return JSON.stringify(output)
    } catch (err) {
      // Wrong shape: hand the raw text back so generateJson can retry with feedback.
      if (NoObjectGeneratedError.isInstance(err)) return err.text ?? ''
      const status = statusOf(err)
      const name = (err as { name?: string }).name
      const isBusy = status === 429 || status === 503 || status === 500 || name === 'TimeoutError' || name === 'AbortError'
      if (isBusy) {
        busy += 1
        const after = retryAfterOf(err)
        if (after !== undefined) retryAfter = Math.min(retryAfter ?? after, after)
      }
      console.warn(`[ai] ${label} failed (${status ?? name ?? 'error'}); trying next model`)
      lastError = err
    }
  }
  if (busy > 0) throw new AiRateLimitError(retryAfter ?? 60)
  const status = statusOf(lastError)
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    throw new AiConfigError(`AI provider refused the request (${status}); check the API keys and model names`)
  }
  throw lastError
}

let caller: ModelCaller = defaultCaller

/** Replace the model call (local mock server only). */
export function setModelCaller(fn: ModelCaller): void {
  caller = fn
}

/**
 * Ask the model for JSON matching `schema`. The reply is parsed and validated
 * with zod; if it is not valid JSON or fails validation, the call is retried
 * once with the error explained. Throws AiInvalidOutputError if both fail.
 */
export async function generateJson<S extends z.ZodType>(opts: {
  system: string
  prompt: string
  schema: S
  effort?: Effort
}): Promise<z.infer<S>> {
  let prompt = opts.prompt
  let lastProblem = ''

  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await caller({ system: opts.system, prompt, schema: opts.schema, ...(opts.effort ? { effort: opts.effort } : {}) })
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      lastProblem = 'Reply was not valid JSON.'
      prompt = `${opts.prompt}\n\nYour previous reply was not valid JSON. Reply with JSON only, matching the schema.`
      continue
    }
    const result = opts.schema.safeParse(parsed)
    if (result.success) return result.data
    lastProblem = z.prettifyError(result.error)
    prompt = `${opts.prompt}\n\nYour previous reply did not match the required format:\n${lastProblem}\nReply again with corrected JSON only.`
  }
  throw new AiInvalidOutputError(lastProblem)
}
