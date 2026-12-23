import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { SessionReport, SessionSummary } from '@shared/types'
import { DistractionTimeline } from './DistractionTimeline'
import { minutes, sessionLabel } from './format'
import { ConfidenceTile, Panel, Tile } from './Tiles'
import { TopSites } from './TopSites'

export function SessionView({ version }: { version: number }) {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [report, setReport] = useState<SessionReport | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<SessionSummary[]>(IPC.report.sessions).then(setSessions)
  }, [version])

  useEffect(() => {
    void window.studypaw.invoke<SessionReport | null>(IPC.report.session, selected ?? undefined).then(setReport)
  }, [selected, version])

  if (!sessions) return <p>Loading…</p>
  if (!report) return <p className="muted">No sessions yet. Finish a study session and its report shows up here.</p>

  const s = report.summary
  const counted = s.distractions.filter((d) => !d.overridden).length
  const focusedPct = s.studyMs > 0 ? Math.round((100 * Math.max(0, s.studyMs - s.distractedMs)) / s.studyMs) : 0
  const { quiz } = report

  return (
    <>
      <select className="rp-select" value={s.id} onChange={(e) => setSelected(e.target.value)}>
        {sessions.map((x) => (
          <option key={x.id} value={x.id}>
            {sessionLabel(x.startedAt, x.studyMs, x.focusScore)}
            {x.test ? ' · demo run' : ''}
          </option>
        ))}
      </select>

      <div className="rp-tiles">
        <Tile
          label="Focus score"
          value={<span className="rp-hero">{s.focusScore}</span>}
          sub={`${focusedPct}% focused − ${counted} distraction${counted === 1 ? '' : 's'} × 3`}
        />
        <Tile label="Studied" value={minutes(s.studyMs)} sub={`${minutes(s.distractedMs)} distracted`} />
        <Tile label="Distractions" value={counted} sub={s.overrides ? `${s.overrides} marked “for study”` : 'none marked “for study”'} />
        <Tile
          label="Quiz"
          value={quiz.answered ? `${quiz.correct}/${quiz.answered}` : '—'}
          sub={quiz.skipped ? `${quiz.skipped} skipped` : quiz.answered ? 'none skipped' : 'no quiz'}
        />
        <ConfidenceTile quiz={quiz} />
        <Tile label="Pet XP" value={s.xpEarned ? `+${s.xpEarned}` : '0'} sub="focus, full session and quiz" />
      </div>

      <Panel title="Distraction timeline">
        <DistractionTimeline summary={s} />
      </Panel>

      <div className="rp-three">
        <Panel title="Top distracting sites">
          <TopSites sites={report.topSites} />
        </Panel>
        <Panel title="Work done">
          {s.taskTitle ? (
            <p>
              <span className="muted">Task:</span> {s.taskTitle}
              {s.goalTitle && (
                <>
                  <br />
                  <span className="muted">Goal:</span> 🎯 {s.goalTitle}
                </>
              )}
            </p>
          ) : (
            <p className="muted">No current task was set.</p>
          )}
          {s.completedTaskTitles.length > 0 || s.completedChunkTitles?.length ? (
            <ul className="rp-list">
              {s.completedTaskTitles.map((t) => (
                <li key={t}>✅ {t}</li>
              ))}
              {s.completedChunkTitles?.map((t) => (
                <li key={`chunk-${t}`}>☑️ {t} <span className="muted">· chunk</span></li>
              ))}
            </ul>
          ) : (
            <p className="muted">No tasks or plan chunks marked done.</p>
          )}
        </Panel>
        <Panel title="Weak topics">
          {report.weakTopics.length ? (
            <ul className="rp-list">
              {report.weakTopics.map((w) => (
                <li key={w.topic}>
                  {w.topic} <span className="muted">· missed {w.misses}×</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing to review yet.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
