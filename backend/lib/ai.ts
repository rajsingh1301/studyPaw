import { generateText, NoObjectGeneratedError, Output } from 'ai'
import { z } from 'zod'

/**
 * The ONLY module that talks to an AI provider. Endpoints call generateJson()
 * with a zod schema; swapping providers later means changing this file only.
 *
 * Provider: Vercel AI Gateway through the AI SDK (plain "provider/model"
 * strings). On Vercel it authenticates with the project's OIDC token, so no
 * provider API key is needed; locally it uses VERCEL_OIDC_TOKEN from
 * `vercel env pull` (or an AI_GATEWAY_API_KEY).
 *
 * Models (all with zero data retention and no training on prompts):
 *   main:      anthropic/claude-haiku-5.5 — fast, cheap, good at classification
 *   fallbacks: openai/gpt-5.4-nano, google/gemini-3.8-flash — other companies,
 *              so one provider being busy doesn't stop the app
 * Override with AI_GATEWAY_MODEL and AI_GATEWAY_FALLBACK_MODELS (comma-separated).
 */

export const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5'
export const DEFAULT_FALLBACK_MODELS = ['openai/gpt-5.4-nano', 'google/gemini-3.8-flash']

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

/** One raw model call: returns the model's JSON text. Swappable for local mock runs. */
export type ModelCaller = (req: { system: string; prompt: string; schema: z.ZodType; model: string }) => Promise<string>

/** Longest we wait for one call, including the gateway's own fallbacks. */
const CALL_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 45_000

function fallbackModels(): string[] {
  const raw = process.env.AI_GATEWAY_FALLBACK_MODELS
  return raw === undefined ? DEFAULT_FALLBACK_MODELS : raw.split(',').map((m) => m.trim()).filter(Boolean)
}

const gatewayCaller: ModelCaller = async ({ system, prompt, schema, model }) => {
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    throw new AiConfigError('No AI Gateway credentials: deploy on Vercel or set AI_GATEWAY_API_KEY / VERCEL_OIDC_TOKEN')
  }
  try {
    const { output } = await generateText({
      model,
      system,
      prompt,
      output: Output.object({ schema }),
      // Short structured answers don't need long reasoning; keeps latency and cost down.
      reasoning: 'low',
      maxRetries: 1,
      timeout: CALL_TIMEOUT_MS,
      providerOptions: { gateway: { models: fallbackModels() } }
    })
    return JSON.stringify(output)
  } catch (err) {
    // Wrong shape: hand the raw text back so generateJson can retry with feedback.
    if (NoObjectGeneratedError.isInstance(err)) return err.text ?? ''
    const status = statusOf(err)
    if (status === 429 || status === 503 || isTimeout(err)) throw new AiRateLimitError(retryAfterOf(err) ?? 30)
    // 402: the AI Gateway credit is used up.
    if (status === 402) throw new AiRateLimitError(24 * 3600)
    if (status === 401 || status === 403) throw new AiConfigError(`AI Gateway refused the request (${status})`)
    throw err
  }
}

/** HTTP status from an AI SDK / gateway error, looking through retry wrappers. */
function statusOf(err: unknown): number | undefined {
  const seen = new Set<unknown>()
  let e: unknown = err
  while (e && typeof e === 'object' && !seen.has(e)) {
    seen.add(e)
    const status = (e as { statusCode?: number }).statusCode ?? (e as { status?: number }).status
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

function isTimeout(err: unknown): boolean {
  const name = (err as { name?: string }).name
  return name === 'TimeoutError' || name === 'AbortError'
}

let caller: ModelCaller = gatewayCaller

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
}): Promise<z.infer<S>> {
  const model = process.env.AI_GATEWAY_MODEL || DEFAULT_MODEL
  let prompt = opts.prompt
  let lastProblem = ''

  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await caller({ system: opts.system, prompt, schema: opts.schema, model })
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
