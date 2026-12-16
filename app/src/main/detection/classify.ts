import type { Classification, ClassifiedWindow, WindowInfo } from '@shared/types'

export interface Lists {
  allowlist: string[]
  blocklist: string[]
  /** Sites the AI should judge from the title (e.g. YouTube). */
  ambiguous: string[]
}

/**
 * True if `term` appears in `text` as a whole word/phrase (case-insensitive).
 * "Word" matches "Report.docx - Word" but not "WordPress" or "Password".
 */
export function matchesTerm(text: string, term: string): boolean {
  const t = term.trim().toLowerCase()
  if (!t) return false
  const hay = text.toLowerCase()
  const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)
  let from = 0
  for (;;) {
    const i = hay.indexOf(t, from)
    if (i < 0) return false
    // Only require a boundary on sides where the term itself starts/ends with a word character.
    const okBefore = !isWordChar(t[0]) || !isWordChar(hay[i - 1])
    const okAfter = !isWordChar(t[t.length - 1]) || !isWordChar(hay[i + t.length])
    if (okBefore && okAfter) return true
    from = i + 1
  }
}

/**
 * Key for caching/allowing a title: drops things that change while the page
 * stays the same — leading notification counts like "(3) ", spinner and other
 * symbol characters — and collapses whitespace.
 */
export function normalizeTitle(title: string): string {
  return title
    .replace(/^\s*[([]\d+\+?[)\]]\s*/u, '')
    .replace(/[\p{So}\p{Sk}\u2800-\u28FF]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

const BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'brave', 'opera', 'arc', 'vivaldi', 'chromium']

/** Web browsers show any site in their title, so the blocklist must win there. */
export function isBrowser(app: string): boolean {
  return BROWSERS.some((b) => matchesTerm(app, b))
}

function firstMatch(text: string, terms: string[]): string | undefined {
  return terms.find((term) => matchesTerm(text, term))
}

export type ListVerdict = Omit<ClassifiedWindow, 'window'> & { matched?: string }

/**
 * Classify a window using the lists only. Order:
 *  1. Title allowed for this session ("This is for study")      -> focus    (override)
 *  2. Allowlist matches the app name, or the title of a non-browser app
 *     (e.g. "reddit.ts — Visual Studio Code")                     -> focus    (allowlist)
 *  3. Ambiguous list matches (YouTube, Reddit…)                   -> unknown  (ambiguous): ask the AI
 *  4. Blocklist matches the title or app                          -> distraction (blocklist)
 *  5. Allowlist matches a browser title (e.g. "Essay - Google Docs") -> focus (allowlist)
 *  6. Otherwise (e.g. a generic browser tab)                      -> unknown  (default): ask the AI
 */
/** `sessionAllowed` holds normalizeTitle() keys. */
export function classifyByLists(win: WindowInfo, lists: Lists, sessionAllowed: ReadonlySet<string>): ListVerdict {
  if (sessionAllowed.has(normalizeTitle(win.title))) return { classification: 'focus', source: 'override' }

  const appAllow =
    firstMatch(win.app, lists.allowlist) ?? (isBrowser(win.app) ? undefined : firstMatch(win.title, lists.allowlist))
  if (appAllow) return { classification: 'focus', source: 'allowlist', matched: appAllow }

  const ambiguous = firstMatch(win.title, lists.ambiguous) ?? firstMatch(win.app, lists.ambiguous)
  if (ambiguous) return { classification: 'unknown', source: 'ambiguous', matched: ambiguous }

  const block = firstMatch(win.title, lists.blocklist) ?? firstMatch(win.app, lists.blocklist)
  if (block) return { classification: 'distraction', source: 'blocklist', matched: block }

  const titleAllow = firstMatch(win.title, lists.allowlist)
  if (titleAllow) return { classification: 'focus', source: 'allowlist', matched: titleAllow }

  return { classification: 'unknown' satisfies Classification, source: 'default' }
}
