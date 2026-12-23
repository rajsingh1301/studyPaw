import type {
  DayStat,
  DistractionEvent,
  QuizResult,
  LearningReport,
  QuizScore,
  SessionSummary,
  TopicMastery,
  WeakTopic,
  SiteStat,
  WeeklyReport,
  WindowInfo
} from '@shared/types'
import { addDays, localDate } from '../util/date'

// Pure report calculations (no Electron), so they're easy to test.

/** Points taken off the focus score per distraction (not counting ones marked "for study"). */
export const PENALTY_PER_DISTRACTION = 3

const SEPARATORS = / [-–—|·] /
const BROWSERS = /^(google chrome|chrome|mozilla firefox|firefox|safari|microsoft edge|edge|brave|opera|arc|vivaldi|chromium)$/i

/**
 * A short site/app name from a window title: sites usually put their name
 * last ("Lofi beats - YouTube", "Home / X"), browsers append themselves.
 * Falls back to the app name when the title is empty.
 */
export function siteName(win: WindowInfo): string {
  if (/ \/ X$/.test(win.title)) return 'X'
  const parts = win.title
    .split(SEPARATORS)
    .map((p) => p.trim())
    .filter((p) => p && !BROWSERS.test(p))
  return (parts.at(-1) ?? win.app ?? 'Unknown').slice(0, 40) || 'Unknown'
}

/** Overlap of a distraction with [from, to], in ms (open distractions run to `to`). */
function overlapMs(e: DistractionEvent, from: number, to: number): number {
  const start = Math.max(e.startedAt, from)
  const end = Math.min(e.endedAt ?? to, to)
  return Math.max(0, end - start)
}

/** Distractions that count against the user (not marked "for study"). */
export const counted = (events: DistractionEvent[]) => events.filter((e) => !e.overridden)

export function distractedMs(events: DistractionEvent[], from: number, to: number): number {
  return counted(events).reduce((sum, e) => sum + overlapMs(e, from, to), 0)
}

/** % of study time focused, minus a penalty per distraction, clamped to 0-100. */
export function focusScore(studyMs: number, distracted: number, distractionCount: number): number {
  if (studyMs <= 0) return 0
  const focusedPct = (100 * Math.max(0, studyMs - distracted)) / studyMs
  return Math.round(Math.min(100, Math.max(0, focusedPct - PENALTY_PER_DISTRACTION * distractionCount)))
}

export function topSites(events: DistractionEvent[], limit = 5, until = Date.now()): SiteStat[] {
  const bySite = new Map<string, SiteStat>()
  for (const e of counted(events)) {
    const site = siteName(e.window)
    const stat = bySite.get(site) ?? { site, count: 0, ms: 0 }
    stat.count += 1
    stat.ms += Math.max(0, (e.endedAt ?? until) - e.startedAt)
    bySite.set(site, stat)
  }
  return [...bySite.values()].sort((a, b) => b.ms - a.ms || b.count - a.count).slice(0, limit)
}

export function quizScore(results: QuizResult[]): QuizScore {
  const answered = results.filter((r) => !r.skipped)
  const rated = answered.filter((r) => r.confidence)
  return {
    correct: answered.filter((r) => r.correct).length,
    answered: answered.length,
    skipped: results.length - answered.length,
    rated: rated.length,
    confidentWrong: rated.filter((r) => r.confidence === 'certain' && !r.correct).length,
    confidentRight: rated.filter((r) => r.confidence === 'certain' && r.correct).length,
    guessedRight: rated.filter((r) => r.confidence === 'guess' && r.correct).length
  }
}

export const focusedMinutes = (s: SessionSummary) => Math.max(0, s.studyMs - s.distractedMs) / 60_000

/**
 * The week at a glance. `streakDays` comes from rewards, so the Report and Home
 * show the same streak (days in a row with a full study session).
 */
export function weekly(sessions: SessionSummary[], streakDays: number, now = Date.now()): WeeklyReport {
  const today = localDate(now)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const inWeek = sessions.filter((s) => dates.includes(localDate(s.startedAt)))

  const days: DayStat[] = dates.map((date) => {
    const daySessions = inWeek.filter((s) => localDate(s.startedAt) === date)
    return {
      date,
      focusMinutes: Math.round(daySessions.reduce((sum, s) => sum + focusedMinutes(s), 0)),
      sessions: daySessions.length
    }
  })

  return {
    days,
    streak: streakDays,
    focusMinutes: days.reduce((sum, d) => sum + d.focusMinutes, 0),
    sessions: inWeek.length,
    avgFocusScore: inWeek.length
      ? Math.round(inWeek.reduce((sum, s) => sum + s.focusScore, 0) / inWeek.length)
      : null,
    topSites: topSites(inWeek.flatMap((s) => s.distractions), 5, now),
    overrides: inWeek.reduce((sum, s) => sum + s.overrides, 0),
    quiz: quizScore(inWeek.flatMap((s) => s.quizResults)),
    tasksCompleted: inWeek.reduce((sum, s) => sum + s.tasksCompleted.length, 0),
    chunksCompleted: inWeek.reduce((sum, s) => sum + (s.completedChunkTitles?.length ?? 0), 0)
  }
}

/**
 * Mastery of every quiz topic, from all answers (skips ignored) and the open weak topics.
 *   needsReview  still has misses to make up (it comes back as a review question)
 *   recovered    was missed, then answered right later: learned from a mistake
 *   mastered     right at least twice, never missed
 *   growing      everything else (e.g. right once)
 */
export function learning(results: QuizResult[], weak: WeakTopic[]): LearningReport {
  const key = (t: string) => t.trim().toLowerCase()
  const weakLeft = new Map(weak.map((w) => [key(w.topic), w.misses]))
  const byTopic = new Map<string, { topic: string; answers: QuizResult[] }>()
  for (const r of [...results].filter((r) => !r.skipped && r.topic.trim()).sort((a, b) => a.answeredAt - b.answeredAt)) {
    const k = key(r.topic)
    const entry = byTopic.get(k) ?? { topic: r.topic.trim(), answers: [] }
    entry.topic = r.topic.trim()
    entry.answers.push(r)
    byTopic.set(k, entry)
  }

  const topics: TopicMastery[] = [...byTopic.entries()].map(([k, { topic, answers }]) => {
    const correct = answers.filter((a) => a.correct).length
    const firstMiss = answers.findIndex((a) => !a.correct)
    const rightAfterMiss = firstMiss >= 0 && answers.slice(firstMiss + 1).some((a) => a.correct)
    const missesLeft = weakLeft.get(k) ?? 0
    const stage: TopicMastery['stage'] =
      missesLeft > 0 ? 'needsReview' : rightAfterMiss ? 'recovered' : firstMiss < 0 && correct >= 2 ? 'mastered' : 'growing'
    return {
      topic,
      stage,
      answered: answers.length,
      correct,
      missesLeft,
      confidentWrong: answers.filter((a) => a.confidence === 'certain' && !a.correct).length,
      lastAnsweredAt: answers.at(-1)!.answeredAt
    }
  })
  const order = { needsReview: 0, growing: 1, recovered: 2, mastered: 3 }
  topics.sort((a, b) => order[a.stage] - order[b.stage] || b.lastAnsweredAt - a.lastAnsweredAt)

  const answered = results.filter((r) => !r.skipped)
  const certain = answered.filter((r) => r.confidence === 'certain')
  return {
    topics,
    answered: answered.length,
    correct: answered.filter((r) => r.correct).length,
    recovered: topics.filter((t) => t.stage === 'recovered').length,
    certainRight: certain.length ? certain.filter((r) => r.correct).length : null,
    certainTotal: certain.length
  }
}
