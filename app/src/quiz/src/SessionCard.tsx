import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { QuizResult, RewardsState, SessionReport } from '@shared/types'

/** XP per right answer (same as main/rewards/rules.ts); added when the break ends. */
const XP_PER_RIGHT_ANSWER = 10

const minutes = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`)

/** The pup's report card for the session that just ended, shown when the break quiz is done. */
export function SessionCard({ sessionId, results }: { sessionId: string; results: QuizResult[] }) {
  const [report, setReport] = useState<SessionReport | null>(null)
  const [rewards, setRewards] = useState<RewardsState | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<SessionReport | null>(IPC.report.session, sessionId).then(setReport)
    void window.studypaw.invoke<RewardsState>(IPC.rewards.get).then(setRewards)
  }, [sessionId])

  if (!report || report.summary.id !== sessionId) return null
  const s = report.summary
  const answered = results.filter((r) => !r.skipped)
  const right = answered.filter((r) => r.correct).length
  const confidentWrong = answered.filter((r) => r.confidence === 'certain' && !r.correct).length
  const distractions = s.distractions.filter((d) => !d.overridden).length
  const xp = s.xpEarned + right * XP_PER_RIGHT_ANSWER
  const great = s.focusScore >= 80

  return (
    <div className={great ? 'card-report great' : 'card-report'}>
      {great && (
        <div className="paw-confetti" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 8.3) % 100}%`, animationDelay: `${(i % 6) * 0.18}s` }}>
              🐾
            </span>
          ))}
        </div>
      )}
      <div className="card-report-top">
        <div className="score-ring" style={{ ['--score' as string]: s.focusScore }}>
          <span>{s.focusScore}</span>
        </div>
        <div>
          <div className="card-report-title">{great ? 'Great focus!' : s.focusScore >= 50 ? 'Solid session' : 'Tough one. Next one counts!'}</div>
          <div className="card-report-sub">Focus score · {minutes(s.studyMs)} studied</div>
        </div>
      </div>
      <div className="card-report-stats">
        <span>🐶 {distractions} distraction{distractions === 1 ? '' : 's'}</span>
        <span>✅ {answered.length ? `${right}/${answered.length} right` : 'no answers'}</span>
        <span>🔥 {rewards?.streakDays ?? 0}-day streak</span>
        <span>{s.test ? '🎬 demo run · no XP' : `⭐ +${xp} XP`}</span>
      </div>
      {confidentWrong > 0 && (
        <div className="card-report-note">
          {confidentWrong === 1 ? 'One confident mistake' : `${confidentWrong} confident mistakes`}: that topic comes back first next break.
        </div>
      )}
    </div>
  )
}
