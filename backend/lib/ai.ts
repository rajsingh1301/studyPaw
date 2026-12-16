import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'

/**
 * The ONLY module that talks to an AI provider. Endpoints call generateJson()
 * with a zod schema; swapping providers later means changing this file only.
 *
 * Provider: Google Gemini via the official @google/genai SDK, using the
 * Interactions API with JSON output mode (mime type application/json + a
 * response schema). store: false so prompts (window titles, task text) are not
 * kept server-side by the provider.
 */

export const DEFAULT_MODEL = 'gemini-3.8-flash'
/** Tried when the main model is overloaded (503) or rate-limited (429). */
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.6-flash'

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

/** One raw model call: returns the model's text output. Swappable for local mock runs. */
export type ModelCaller = (req: { system: string; prompt: string; jsonSchema: object; model: string }) => Promise<string>

let client: GoogleGenAI | null = null

const geminiCaller: ModelCaller = async ({ system, prompt, jsonSchema, model }) => {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new AiConfigError('GEMINI_API_KEY is not set')
  client ??= new GoogleGenAI({ apiKey })

  const call = (m: string) =>
    withTimeout(client!.interactions.create({
      model: m,
      system_instruction: system,
      input: prompt,
      store: false,
      // Short structured answers don't need long reasoning; keeps latency down.
      generation_config: { thinking_level: 'low' },
      response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema }
    }))

  const fallback = process.env.GEMINI_FALLBACK_MODEL ?? DEFAULT_FALLBACK_MODEL
  try {
    return (await call(model)).output_text ?? ''
  } catch (err) {
    if (!isBusy(err)) throw err
    if (fallback && fallback !== model) {
      console.warn(`[ai] ${model} busy (${statusOf(err)}); trying ${fallback}`)
      try {
        return (await call(fallback)).output_text ?? ''
      } catch (err2) {
        if (isBusy(err2)) throw new AiRateLimitError(retryAfterFrom(err2) ?? retryAfterFrom(err))
        throw err2
      }
    }
    throw new AiRateLimitError(retryAfterFrom(err))
  }
}

/** Longest we wait for one model call before giving up (or trying the fallback model). */
const CALL_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 35_000

/** Gemini sometimes never answers when overloaded: treat that like "busy" (503). */
function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Gemini did not answer in time'), { status: 503 })), CALL_TIMEOUT_MS)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const statusOf = (err: unknown) => (err as { status?: number }).status

/** Rate-limited (429) or overloaded (503): worth trying another model / later. */
function isBusy(err: unknown): boolean {
  const status = statusOf(err)
  return status === 429 || status === 503
}

function retryAfterFrom(err: unknown): number | undefined {
  const headers = (err as { headers?: Headers }).headers
  const value = headers && typeof headers.get === 'function' ? headers.get('retry-after') : null
  const seconds = value ? Number(value) : NaN
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined
}

let caller: ModelCaller = geminiCaller

/** Replace the model call (local mock server only). */
export function setModelCaller(fn: ModelCaller): void {
  caller = fn
}

// JSON Schema keywords Gemini's response schema supports (per the SDK docs).
// Anything else (e.g. minLength) is dropped here; zod still enforces it after.
const SUPPORTED = new Set([
  '$id', '$defs', '$ref', '$anchor', 'type', 'format', 'title', 'description', 'enum', 'items',
  'prefixItems', 'minItems', 'maxItems', 'minimum', 'maximum', 'anyOf', 'oneOf', 'properties',
  'additionalProperties', 'required', 'propertyOrdering'
])

function stripUnsupported(node: unknown, isPropertyMap = false): unknown {
  if (Array.isArray(node)) return node.map((n) => stripUnsupported(n))
  if (!node || typeof node !== 'object') return node
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    // Keys of "properties"/"$defs" are names, not keywords: keep them all.
    if (!isPropertyMap && !SUPPORTED.has(key)) continue
    out[key] = stripUnsupported(value, !isPropertyMap && (key === 'properties' || key === '$defs'))
  }
  return out
}

/** zod -> JSON Schema in the subset Gemini accepts. */
export function toGeminiSchema(schema: z.ZodType): object {
  return stripUnsupported(z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'output' })) as object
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
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL
  const jsonSchema = toGeminiSchema(opts.schema)
  let prompt = opts.prompt
  let lastProblem = ''

  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await caller({ system: opts.system, prompt, jsonSchema, model })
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
