import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { LearningReport, MasteryStage } from '@shared/types'
import { Panel, Tile } from './Tiles'

const STAGES: Record<MasteryStage, { icon: string; label: string; hint: string }> = {
  needsReview: { icon: '🥀', label: 'Needs review', hint: 'comes back as a 🔁 review question' },
  growing: { icon: '🌱', label: 'Growing', hint: 'answer it again to make it stick' },
  recovered: { icon: '🌸', label: 'Learned from a mistake', hint: 'missed it, then got it right later' },
  mastered: { icon: '🌳', label: 'Mastered', hint: 'right every time' }
}

/** The knowledge garden: every topic the break quiz has asked about, and how well it has grown. */
export function LearningView({ version }: { version: number }) {
  const [data, setData] = useState<LearningReport | null>(null)
  useEffect(() => {
    void window.studypaw.invoke<LearningReport>(IPC.report.learning).then(setData)
  }, [version])

  if (!data) return <p>Loading…</p>
  if (!data.topics.length) return <p className="muted">Your garden is empty. Answer a break quiz and your first topic gets planted here. 🌱</p>

  const count = (stage: MasteryStage) => data.topics.filter((t) => t.stage === stage).length
  const calibration = data.certainRight === null ? null : Math.round((100 * data.certainRight) / data.certainTotal)

  return (
    <>
      <div className="rp-tiles">
        <Tile label="Topics" value={<span className="rp-hero">{data.topics.length}</span>} sub={`${count('mastered') + count('recovered')} grown · ${count('needsReview')} to review`} />
        <Tile label="Learned from mistakes" value={data.recovered} sub="missed, then right at a later break" />
        <Tile label="Quiz accuracy" value={data.answered ? `${Math.round((100 * data.correct) / data.answered)}%` : '—'} sub={`${data.correct} of ${data.answered} answers`} />
        <Tile
          label="When you're certain"
          value={calibration === null ? '—' : `${calibration}% right`}
          sub={calibration === null ? 'rate “how sure?” in the quiz' : calibration >= 80 ? 'you know what you know' : 'some confident guesses are misconceptions'}
        />
      </div>

      <Panel title="Your knowledge garden">
        <div className="garden-legend">
          {(Object.keys(STAGES) as MasteryStage[]).map((s) => (
            <span key={s}>
              {STAGES[s].icon} {STAGES[s].label} ({count(s)})
            </span>
          ))}
        </div>
        <ul className="garden">
          {data.topics.map((t) => (
            <li key={t.topic} className={`plant ${t.stage}`} title={STAGES[t.stage].hint}>
              <span className="plant-icon" aria-hidden>
                {STAGES[t.stage].icon}
              </span>
              <span className="plant-topic">{t.topic}</span>
              <span className="plant-meta">
                {t.correct}/{t.answered} right
                {t.missesLeft > 0 && ` · ${t.missesLeft} to make up`}
                {t.confidentWrong > 0 && ` · ${t.confidentWrong}× sure but wrong`}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
