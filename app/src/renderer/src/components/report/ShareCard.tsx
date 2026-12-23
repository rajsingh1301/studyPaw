import { useEffect, useRef, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { LearningReport, RewardsState, WeeklyReport } from '@shared/types'
import { Dog } from '../../../../overlay/src/Dog'
import '../../../../overlay/src/dog.css'

/** A shareable picture of the week: the pup (with its accessories), focus, streak and what was learned. */
export function ShareCard({ week }: { week: WeeklyReport }) {
  const ref = useRef<HTMLDivElement>(null)
  const [rewards, setRewards] = useState<RewardsState | null>(null)
  const [learning, setLearning] = useState<LearningReport | null>(null)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<RewardsState>(IPC.rewards.get).then(setRewards)
    void window.studypaw.invoke<LearningReport>(IPC.report.learning).then(setLearning)
  }, [week])

  async function share(action: 'copy' | 'save') {
    const el = ref.current
    if (!el) return
    // Fully on screen and settled (no smooth scrolling) before measuring what to capture.
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    await new Promise((r) => setTimeout(r, 150))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
    const { x, y, width, height } = el.getBoundingClientRect()
    const res = await window.studypaw.invoke<{ ok: boolean; path?: string }>(IPC.report.shareImage, { x, y, width, height }, action)
    setNote(res.ok ? (action === 'copy' ? 'Copied! Paste it anywhere.' : `Saved to ${res.path}`) : null)
  }

  const hours = week.focusMinutes >= 60 ? `${(week.focusMinutes / 60).toFixed(1)} h` : `${week.focusMinutes} min`
  const grown = learning ? learning.topics.filter((t) => t.stage === 'mastered' || t.stage === 'recovered').length : 0
  const accuracy = week.quiz.answered ? Math.round((100 * week.quiz.correct) / week.quiz.answered) : null

  return (
    <section className="share">
      <div className="share-card" ref={ref}>
        <div className="share-pet">
          <Dog mood={week.streak >= 3 ? 'happy' : 'idle'} accessories={rewards?.equipped ?? []} still />
        </div>
        <div className="share-main">
          <div className="share-kicker">My week with StudyPaw</div>
          <div className="share-big">
            <span>{hours} of focus</span>
          </div>
          <div className="share-grid">
            <span>🔥 {week.streak}-day streak</span>
            <span>📚 {week.sessions} sessions</span>
            <span>🌸 {grown} topics grown</span>
            <span>✅ {accuracy === null ? 'no quizzes' : `${accuracy}% quiz accuracy`}</span>
            {week.avgFocusScore !== null && <span>🎯 focus score {week.avgFocusScore}</span>}
            {rewards && <span>⭐ pup level {rewards.level}</span>}
          </div>
        </div>
      </div>
      <div className="share-actions">
        <button className="btn" onClick={() => void share('copy')}>
          Copy image
        </button>
        <button className="btn" onClick={() => void share('save')}>
          Save image
        </button>
        {note && <span className="muted">{note}</span>}
      </div>
    </section>
  )
}
