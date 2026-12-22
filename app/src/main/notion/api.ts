// Minimal Notion API client (only what the task sync needs). Runs in the main
// process with the user's own token; the token never reaches a renderer.

export const NOTION_VERSION = '2026-12-01'

export type NotionErrorKind = 'unauthorized' | 'offline' | 'rateLimited' | 'notFound' | 'other'

export class NotionError extends Error {
  constructor(
    readonly kind: NotionErrorKind,
    message: string
  ) {
    super(message)
  }
}

export interface NotionList<T> {
  results: T[]
  next_cursor: string | null
  has_more: boolean
}

interface Options {
  baseUrl: string
  token: () => string | null
  /** Get a fresh access token after a 401; false if that isn't possible. */
  refresh: () => Promise<boolean>
}

const MAX_RETRIES = 3
const MAX_WAIT_MS = 15_000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class NotionApi {
  constructor(private readonly opts: Options) {}

  async request<T>(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown, query?: [string, string][]): Promise<T> {
    const url = new URL(path, this.opts.baseUrl)
    for (const [k, v] of query ?? []) url.searchParams.append(k, v)
    let refreshed = false
    for (let attempt = 0; ; attempt++) {
      const token = this.opts.token()
      if (!token) throw new NotionError('unauthorized', 'Notion is not connected.')
      let res: Response
      try {
        res = await fetch(url, {
          method,
          headers: {
            authorization: `Bearer ${token}`,
            'notion-version': NOTION_VERSION,
            'content-type': 'application/json'
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(20_000)
        })
      } catch {
        if (attempt < MAX_RETRIES && method === 'GET') {
          await sleep(1000 * 2 ** attempt)
          continue
        }
        throw new NotionError('offline', "Can't reach Notion. Check your internet connection.")
      }
      if (res.ok) return (await res.json()) as T

      if (res.status === 401 && !refreshed) {
        refreshed = true
        if (await this.opts.refresh()) continue
      }
      if (res.status === 401 || res.status === 403) {
        throw new NotionError('unauthorized', 'StudyPaw lost access to Notion. Connect Notion again.')
      }
      if ((res.status === 429 || res.status === 529 || (res.status >= 500 && method === 'GET')) && attempt < MAX_RETRIES) {
        const retryAfter = Number(res.headers.get('retry-after'))
        await sleep(Math.min(MAX_WAIT_MS, retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt + Math.random() * 500))
        continue
      }
      if (res.status === 429) throw new NotionError('rateLimited', 'Notion is busy. Try syncing again in a minute.')
      if (res.status === 404) throw new NotionError('notFound', "That isn't shared with StudyPaw in Notion any more.")
      throw new NotionError('other', `Notion had a problem (${res.status}). Try again later.`)
    }
  }

  /** Every result of a paginated POST (search, query) or GET (block children), up to `max`. */
  async all<T>(method: 'GET' | 'POST', path: string, body: Record<string, unknown> = {}, query: [string, string][] = [], max = 500): Promise<T[]> {
    const out: T[] = []
    let cursor: string | null = null
    do {
      const page: NotionList<T> =
        method === 'GET'
          ? await this.request('GET', path, undefined, [...query, ['page_size', '100'], ...(cursor ? ([['start_cursor', cursor]] as [string, string][]) : [])])
          : await this.request('POST', path, { ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }, query)
      out.push(...page.results)
      cursor = page.has_more ? page.next_cursor : null
    } while (cursor && out.length < max)
    return out.slice(0, max)
  }
}
