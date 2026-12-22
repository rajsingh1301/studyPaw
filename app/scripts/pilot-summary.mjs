// Summarise StudyPaw pilot data: one Markdown table row per participant.
//
//   node scripts/pilot-summary.mjs <data folder> [<data folder> ...]
//
// A participant's data folder (copy it, or have them send it to you):
//   macOS:   ~/Library/Application Support/StudyPaw/data
//   Windows: %APPDATA%\StudyPaw\data
// Only counts and scores are printed: no window titles, task text or answers.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (dir, file) => {
  try {
    return JSON.parse(readFileSync(join(dir, file), 'utf8'))
  } catch {
    return []
  }
}
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '—')
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : '—')
const day = (ms) => new Date(ms).toISOString().slice(0, 10)
const halves = (xs) => [xs.slice(0, Math.floor(xs.length / 2)), xs.slice(Math.floor(xs.length / 2))]

function summarise(dir, label) {
  const sessions = read(dir, 'sessions.json').filter((s) => !s.test).sort((a, b) => a.startedAt - b.startedAt)
  const ids = new Set(sessions.map((s) => s.id))
  const results = read(dir, 'quiz-results.json').filter((r) => ids.has(r.sessionId)).sort((a, b) => a.answeredAt - b.answeredAt)
  const answered = results.filter((r) => !r.skipped)

  const studyMs = sessions.reduce((n, s) => n + s.studyMs, 0)
  const focusedMin = Math.round(sessions.reduce((n, s) => n + Math.max(0, s.studyMs - s.distractedMs), 0) / 60_000)
  const distractions = sessions.reduce((n, s) => n + s.distractions.filter((d) => !d.overridden).length, 0)
  const [focusA, focusB] = halves(sessions.map((s) => s.focusScore))
  const [quizA, quizB] = halves(answered)
  const rated = answered.filter((r) => r.confidence)

  // A weak topic "recovered": missed once, answered right at a later break.
  const missedAt = new Map()
  const recovered = new Set()
  for (const r of answered) {
    const t = r.topic.trim().toLowerCase()
    if (!r.correct && !missedAt.has(t)) missedAt.set(t, r.answeredAt)
    else if (r.correct && missedAt.has(t) && r.answeredAt > missedAt.get(t)) recovered.add(t)
  }

  return [
    label,
    new Set(sessions.map((s) => day(s.startedAt))).size,
    sessions.length,
    focusedMin,
    `${avg(focusA)} → ${avg(focusB)}`,
    studyMs ? (distractions / (studyMs / 3_600_000)).toFixed(1) : '—',
    `${answered.length} (${results.length - answered.length} skipped)`,
    `${pct(quizA.filter((r) => r.correct).length, quizA.length)} → ${pct(quizB.filter((r) => r.correct).length, quizB.length)}`,
    `${rated.length}: ${rated.filter((r) => r.confidence === 'certain' && !r.correct).length} sure & wrong, ${rated.filter((r) => r.confidence === 'guess' && r.correct).length} lucky`,
    `${recovered.size} of ${missedAt.size}`
  ]
}

const dirs = process.argv.slice(2)
if (!dirs.length) {
  console.error('Usage: node scripts/pilot-summary.mjs <data folder> [...]')
  process.exit(1)
}
const head = ['Participant', 'Days', 'Sessions', 'Focused min', 'Focus score (1st half → 2nd)', 'Distractions / h', 'Quiz answers', 'Quiz accuracy (1st half → 2nd)', 'Confidence ratings', 'Weak topics recovered']
console.log(`| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|`)
// Participants are numbered in the order given (P1, P2, …), so no names end up in the write-up.
dirs.forEach((dir, i) => console.log(`| ${summarise(dir, `P${i + 1}`).join(' | ')} |`))
