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

  try {
    const interaction = await client.interactions.create({
      model,
      system_instruction: system,
      input: prompt,
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema }
    })
    return interaction.output_text ?? ''
  } catch (err) {
    const status = (err as { status?: number }).status
    if (status === 429) throw new AiRateLimitError(retryAfterFrom(err))
    throw err
  }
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

/** zod -> JSON Schema in the subset Gemini accepts. */
function toGeminiSchema(schema: z.ZodType): object {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'output' }) as Record<string, unknown>
  delete json.$schema
  return json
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
