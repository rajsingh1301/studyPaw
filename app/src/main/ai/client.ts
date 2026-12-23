import { z } from 'zod'
import type { AiError, AiResult } from '@shared/types'
import { config } from '../config'

// HTTP client for the StudyPaw backend (backend/api/ai/*). Sends X-App-Key,
// times out, validates responses with zod and turns every failure into a
// friendly AiError value instead of throwing.
//
// Privacy: only window titles and task/study text are sent.

// ---------- Response shapes of the backend API ----------

const PlanResponse = z.object({
  chunks: z.array(z.object({ title: z.string(), estimatedSessions: z.number().int().min(1), goal: z.string() })).min(1)
})
const ClassifyResponse = z.object({ label: z.enum(['study', 'distraction']), reason: z.string() })
const QuizResponse = z.object({
  questions: z
    .array(
      z.object({
        type: z.enum(['multipleChoice', 'shortAnswer']),
        topic: z.string(),
        question: z.string(),
        options: z.array(z.string()),
        answer: z.string(),
        explanation: z.string()
      })
    )
    .min(1)
})
const GradeResponse = z.object({ correct: z.boolean(), explanation: z.string() })
const AgendaResponse = z.object({
  message: z.string(),
  items: z
    .array(
      z.object({
        taskId: z.string(),
        sessions: z.number().int().min(1),
        why: z.string(),
        stayOn: z.array(z.string()),
        avoid: z.array(z.string())
      })
    )
    .min(1)
})
const NotionTokenResponse = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().nullable(),
  workspaceName: z.string().nullable(),
  workspaceIcon: z.string().nullable(),
  botId: z.string()
})

export type PlanData = z.infer<typeof PlanResponse>
export type ClassifyData = z.infer<typeof ClassifyResponse>
export type QuizData = z.infer<typeof QuizResponse>
export type GradeData = z.infer<typeof GradeResponse>
export type NotionTokenData = z.infer<typeof NotionTokenResponse>
export type AgendaData = z.infer<typeof AgendaResponse>

// ---------- Transport ----------

// Generous: Gemini can take tens of seconds when busy. The UI shows progress meanwhile.
const TIMEOUT_MS = { plan: 75_000, quiz: 75_000, grade: 45_000, classify: 20_000, agenda: 90_000 } as const

const fail = (error: AiError): AiResult<never> => ({ ok: false, error })

// ---------- The AI limit ----------
// When the server says the AI limit is used up (for hours, not a short busy
// spell), every AI feature waits until it resets instead of asking again and
// again. Everything else (timer, block/allow lists, today's plan, Notion) carries on.

const LIMIT_MESSAGE = 'The AI limit is used up for now — AI features will work again later.'
/** How long to wait if the server doesn't say (it normally does). */
const DEFAULT_LIMIT_WAIT_S = 60 * 60
let limitedUntil = 0
const limitListeners: ((until: number) => void)[] = []

/** When the AI can be asked again, or 0 if it can now. */
export function aiLimitedUntil(): number {
  return Date.now() < limitedUntil ? limitedUntil : 0
}

/** Call `fn` when the AI limit is reached (once, not again while it lasts). */
export function onLimitReached(fn: (until: number) => void): void {
  limitListeners.push(fn)
}

function limitReached(retryAfterSeconds: number | undefined): void {
  const wasLimited = aiLimitedUntil() > 0
  limitedUntil = Date.now() + (retryAfterSeconds ?? DEFAULT_LIMIT_WAIT_S) * 1000
  if (!wasLimited) for (const fn of limitListeners) fn(limitedUntil)
}

export function isConfigured(): boolean {
  return Boolean(config.BACKEND_URL) && Boolean(config.APP_KEY) && config.APP_KEY !== 'REPLACE_WITH_APP_KEY'
}

async function post<T>(path: string, body: unknown, schema: z.ZodType<T>, timeoutMs: number): Promise<AiResult<T>> {
  if (!isConfigured()) {
    return fail({
      kind: 'notConfigured',
      message: 'AI features need the StudyPaw backend. Set MAIN_VITE_BACKEND_URL and MAIN_VITE_APP_KEY in app/.env.'
    })
  }
  // Only AI calls wait out the limit: Notion sign-in uses the same server but no AI.
  const isAi = path.startsWith('/api/ai/')
  const waitLeft = isAi ? aiLimitedUntil() - Date.now() : 0
  if (waitLeft > 0) return fail({ kind: 'rateLimited', message: LIMIT_MESSAGE, retryAfterSeconds: Math.ceil(waitLeft / 1000) })

  let res: Response
  try {
    res = await fetch(new URL(path, config.BACKEND_URL), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-app-key': config.APP_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (err) {
    const name = (err as { name?: string }).name
    if (name === 'TimeoutError' || name === 'AbortError') {
      return fail({ kind: 'timeout', message: 'The AI took too long to answer. Please try again.' })
    }
    return fail({ kind: 'offline', message: "Can't reach the StudyPaw server. Check your internet connection." })
  }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    json = undefined
  }

  if (!res.ok) {
    const apiError = (json as { error?: { code?: string; message?: string; retryAfterSeconds?: number } })?.error
    const retry = apiError?.retryAfterSeconds ?? (Number(res.headers.get('retry-after')) || undefined)
    if (res.status === 429) {
      if (apiError?.code === 'ai_quota' || apiError?.code === 'daily_limit' || (retry ?? 0) > 3600) {
        if (isAi) limitReached(retry)
        return fail({
          kind: 'rateLimited',
          message: LIMIT_MESSAGE,
          ...(retry ? { retryAfterSeconds: retry } : {})
        })
      }
      const wait = !retry ? ' Try again in a minute.' : retry < 90 ? ` Try again in ${retry}s.` : ` Try again in ${Math.ceil(retry / 60)} min.`
      return fail({
        kind: 'rateLimited',
        message:
          apiError?.code === 'ai_busy' ? `The AI is busy right now.${wait}` : `Slow down a little — too many AI requests.${wait}`,
        ...(retry ? { retryAfterSeconds: retry } : {})
      })
    }
    if (res.status === 401) {
      return fail({ kind: 'unauthorized', message: "The app key doesn't match the server's APP_KEY." })
    }
    return fail({ kind: 'server', message: apiError?.message ?? `The server had a problem (${res.status}). Please try again.` })
  }

  const parsed = schema.safeParse(json)
  if (!parsed.success) return fail({ kind: 'badResponse', message: 'The server sent an unexpected answer. Please try again.' })
  return { ok: true, data: parsed.data }
}

// ---------- Endpoints ----------

export function plan(input: { taskTitle: string; taskNotes: string; studyMinutes: number }): Promise<AiResult<PlanData>> {
  return post('/api/ai/plan', input, PlanResponse, TIMEOUT_MS.plan)
}

export function classify(input: { windowTitle: string; currentTaskTitle?: string }): Promise<AiResult<ClassifyData>> {
  return post('/api/ai/classify', input, ClassifyResponse, TIMEOUT_MS.classify)
}

export function quiz(input: { content: string; reviewTopics?: string[] }): Promise<AiResult<QuizData>> {
  return post('/api/ai/quiz', input, QuizResponse, TIMEOUT_MS.quiz)
}

export function grade(input: { question: string; expectedAnswer: string; userAnswer: string }): Promise<AiResult<GradeData>> {
  return post('/api/ai/grade', input, GradeResponse, TIMEOUT_MS.grade)
}

/** Exchange a Notion sign-in code (or a refresh token) for the user's Notion tokens. */
export function notionToken(input: { code: string } | { refreshToken: string }): Promise<AiResult<NotionTokenData>> {
  return post('/api/notion/token', input, NotionTokenResponse, 20_000)
}

/** The page that starts "Connect Notion" in the browser. */
export function notionLoginUrl(port: number, state: string): string {
  const url = new URL('/api/notion/login', config.BACKEND_URL)
  url.searchParams.set('port', String(port))
  url.searchParams.set('state', state)
  return url.toString()
}

export interface AgendaInput {
  today: string
  studyMinutes: number
  sessions: number
  tasks: { id: string; title: string; notes: string; dueDate?: string; status: 'todo' | 'inProgress'; list?: string }[]
}

/** "Plan my day" across all open tasks. */
export function agenda(input: AgendaInput): Promise<AiResult<AgendaData>> {
  return post('/api/ai/agenda', input, AgendaResponse, TIMEOUT_MS.agenda)
}

/** Whether the backend has a Notion integration set up (false if it can't be reached either). */
export async function notionAvailable(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isConfigured()) return { ok: false, message: 'Connecting Notion needs the StudyPaw server, which this build is not set up for.' }
  try {
    const res = await fetch(new URL('/api/notion/login?check=1', config.BACKEND_URL), { signal: AbortSignal.timeout(10_000) })
    const body = (await res.json()) as { configured?: boolean }
    return body.configured ? { ok: true } : { ok: false, message: "Notion isn't set up on the StudyPaw server yet. Local tasks work as usual." }
  } catch {
    return { ok: false, message: "Can't reach the StudyPaw server. Check your internet connection and try again." }
  }
}
