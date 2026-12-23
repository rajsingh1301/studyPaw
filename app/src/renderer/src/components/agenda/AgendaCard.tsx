import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Agenda, AiResult, Settings, TimerState } from '@shared/types'
import { setCurrentTask, useTasks } from '../tasks/useTasks'
import './agenda.css'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Plan my day": the pup orders today's tasks and says where to stay for each. */
export function AgendaCard() {
  const [agenda, setAgenda] = useState<Agenda | null | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [studyMinutes, setStudyMinutes] = useState(25)
  const { tasks, current } = useTasks()

  useEffect(() => {
    void window.studypaw.invoke<Agenda | null>(IPC.ai.agenda).then(setAgenda)
    void window.studypaw.invoke<Settings>(IPC.settings.get).then((s) => setStudyMinutes(s.timer.studyMinutes))
    return window.studypaw.on<Agenda | null>(IPC.ai.agendaChanged, setAgenda)
  }, [])

  async function plan() {
    setLoading(true)
    setError(null)
    const res = await window.studypaw.invoke<AiResult<Agenda>>(IPC.ai.makeAgenda)
    setLoading(false)
    if (res.ok) setAgenda(res.data)
    else setError(res.error.message)
  }

  async function start(taskId: string) {
    setCurrentTask(taskId, null)
    const timer = await window.studypaw.invoke<TimerState>(IPC.timer.get)
    if (timer.phase === 'idle') await window.studypaw.invoke(IPC.timer.start)
  }

  if (agenda === undefined || !tasks) return null
  const openTasks = tasks.filter((t) => t.status !== 'done')
  const status = new Map(tasks.map((t) => [t.id, t.status]))
  const stale = agenda && agenda.date !== today()

  if (!agenda || stale) {
    return (
      <section className="agenda">
        <div className="agenda-head">
          <div>
            <h3>Plan my day</h3>
            <p className="muted">
              {openTasks.length
                ? `Your pup reads your ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'}${tasks.some((t) => t.source === 'notion') ? ' (Notion too)' : ''}, picks what to do first, and tells you where to stay on screen for each.`
                : 'Add tasks or connect Notion, and your pup will plan your day from them.'}
            </p>
          </div>
          <button className="btn primary" disabled={loading || !openTasks.length} onClick={() => void plan()}>
            {loading ? 'Planning…' : stale ? 'Plan today' : 'Plan my day'}
          </button>
        </div>
        {loading && <p className="muted">Your pup is reading your tasks…</p>}
        {error && <p className="plan-error">{error}</p>}
      </section>
    )
  }

  const totalSessions = agenda.items.reduce((n, i) => n + i.sessions, 0)
  return (
    <section className="agenda">
      <div className="agenda-head">
        <div>
          <h3>Today's plan</h3>
          <p className="agenda-message">🐾 {agenda.message}</p>
          <p className="muted agenda-total">
            {totalSessions} session{totalSessions === 1 ? '' : 's'}, about {Math.round((totalSessions * studyMinutes) / 6) / 10} hours of focus
          </p>
        </div>
        <button className="link-btn" disabled={loading} onClick={() => void plan()}>
          {loading ? 'Planning…' : 'Re-plan'}
        </button>
      </div>
      {error && <p className="plan-error">{error}</p>}
      <ol className="agenda-list">
        {agenda.items.map((item) => {
          const done = status.get(item.taskId) === 'done'
          const gone = !status.has(item.taskId)
          const isCurrent = current.taskId === item.taskId
          return (
            <li key={item.taskId} className={['agenda-item', done && 'done', isCurrent && 'current'].filter(Boolean).join(' ')}>
              <div className="agenda-main">
                <div className="agenda-title">
                  <span className={isCurrent ? 'agenda-title-text hl-text' : 'agenda-title-text'}>{item.title}</span>
                  <span className="agenda-sessions">
                    {item.sessions} × {studyMinutes} min
                  </span>
                </div>
                <div className="agenda-why">{item.why}</div>
                <div className="agenda-chips">
                  {item.stayOn.map((p) => (
                    <span key={`s-${p}`} className="chip stay" title="Stay here for this task">
                      ✓&nbsp;{p}
                    </span>
                  ))}
                  {item.avoid.map((p) => (
                    <span key={`a-${p}`} className="chip avoid" title="Your pup barks at this during this task">
                      ✕&nbsp;{p}
                    </span>
                  ))}
                </div>
              </div>
              {done ? (
                <span className="agenda-badge">Done ✓</span>
              ) : gone ? (
                <span className="agenda-badge muted">Removed</span>
              ) : isCurrent ? (
                <span className="agenda-now">Now</span>
              ) : (
                <button className="btn" onClick={() => void start(item.taskId)}>
                  Start
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
