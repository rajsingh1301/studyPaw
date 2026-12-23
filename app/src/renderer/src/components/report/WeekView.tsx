import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { WeeklyReport } from '@shared/types'
import { ConfidenceTile, Panel, Tile } from './Tiles'
import { TopSites } from './TopSites'
import { WeeklyCharts } from './WeeklyCharts'
import { ShareCard } from './ShareCard'

export function WeekView({ version }: { version: number }) {
  const [week, setWeek] = useState<WeeklyReport | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<WeeklyReport>(IPC.report.weekly).then(setWeek)
  }, [version])

  if (!week) return <p>Loading…</p>
  const hours = (week.focusMinutes / 60).toFixed(week.focusMinutes >= 600 ? 0 : 1)

  return (
    <>
      <div className="rp-tiles">
        <Tile
          label="Current streak"
          value={<span className="rp-hero">{week.streak}</span>}
          sub={week.streak === 1 ? 'day 🔥' : week.streak ? 'days in a row 🔥' : 'finish a full session to start one'}
        />
        <Tile label="Focused this week" value={week.focusMinutes < 60 ? `${week.focusMinutes} min` : `${hours} h`} sub={`${week.sessions} sessions`} />
        <Tile label="Avg focus score" value={week.avgFocusScore ?? '—'} sub={`${week.overrides} marked “for study”`} />
        <Tile
          label="Quiz"
          value={week.quiz.answered ? `${week.quiz.correct}/${week.quiz.answered}` : '—'}
          sub={`${week.tasksCompleted} task${week.tasksCompleted === 1 ? '' : 's'}, ${week.chunksCompleted} chunk${week.chunksCompleted === 1 ? '' : 's'} done`}
        />
        <ConfidenceTile quiz={week.quiz} />
      </div>

      <Panel title="Last 7 days">
        <WeeklyCharts days={week.days} />
      </Panel>

      <Panel title="Top distracting sites this week">
        <TopSites sites={week.topSites} />
      </Panel>

      <Panel title="Share my week">
        <ShareCard week={week} />
      </Panel>
    </>
  )
}
