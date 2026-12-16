import { useState } from 'react'
import { IPC } from '@shared/ipc'
import type { AiResult, CurrentTask, Task, TaskPlan } from '@shared/types'
import { setCurrentTask, useCachedPlan } from './useTasks'

/** "Plan this task": shows AI chunks; the user picks one as the session goal. */
export function PlanPanel({ task, current }: { task: Task; current: CurrentTask }) {
  const [plan, setPlan] = useCachedPlan(task.id)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const stale = plan !== null && plan.basedOn !== `${task.title}\n${task.notes}`

  async function makePlan(force: boolean) {
    setLoading(true)
    setError(null)
    const result = await window.studypaw.invoke<AiResult<TaskPlan>>(IPC.ai.planTask, task.id, { force })
    setLoading(false)
    if (result.ok) setPlan(result.data)
    else setError(result.error.message)
  }

  return (
    <div className="plan-panel">
      {!plan && !loading && (
        <button className="btn primary" onClick={() => void makePlan(false)}>
          ✨ Plan this task
        </button>
      )}
      {loading && <p className="muted">Planning… breaking the task into study sessions.</p>}
      {error && <p className="plan-error">{error}</p>}

      {plan && !loading && (
        <>
          {stale && (
            <p className="plan-stale">
              The task changed since this plan was made.{' '}
              <button className="link-btn" onClick={() => void makePlan(true)}>
                Replan
              </button>
            </p>
          )}
          <ol className="chunks">
            {plan.chunks.map((chunk) => {
              const isGoal = current.taskId === task.id && current.chunkId === chunk.id
              return (
                <li key={chunk.id} className={isGoal ? 'chunk is-goal' : 'chunk'}>
                  <div className="chunk-main">
                    <div className="chunk-title">{chunk.title}</div>
                    <div className="chunk-goal">{chunk.goal}</div>
                    <div className="chunk-meta muted">
                      {chunk.estimatedSessions} session{chunk.estimatedSessions === 1 ? '' : 's'} · ~{chunk.estimateMinutes} min
                    </div>
                  </div>
                  {isGoal ? (
                    <span className="chunk-badge">Session goal</span>
                  ) : (
                    <button className="btn" onClick={() => setCurrentTask(task.id, chunk.id)}>
                      Use as session goal
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
          {!stale && (
            <button className="link-btn" onClick={() => void makePlan(true)}>
              Replan
            </button>
          )}
        </>
      )}
    </div>
  )
}
