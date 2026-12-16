import type { Task } from '@shared/types'
import { setCurrentTask, useCachedPlan, useTasks } from './useTasks'
import './tasks.css'

/** "Working on: …" banner with the session goal, shown on Home and Tasks. */
export function CurrentTaskBar({ onPick }: { onPick?: () => void }) {
  const { tasks, current } = useTasks()
  const [plan] = useCachedPlan(current.taskId, current.chunkId)
  const task: Task | undefined = tasks?.find((t) => t.id === current.taskId)
  const chunk = plan?.chunks.find((c) => c.id === current.chunkId)

  if (!tasks) return null
  if (!task) {
    return (
      <div className="current-bar empty">
        <span>No current task.</span>
        {onPick && (
          <button className="link-btn" onClick={onPick}>
            Pick one
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="current-bar">
      <div>
        <div className="current-label">Working on</div>
        <div className="current-title">{task.title}</div>
        {chunk ? (
          <div className="current-goal">
            🎯 {chunk.title} — <span className="muted">{chunk.goal}</span>
          </div>
        ) : (
          <div className="muted current-goal">No session goal — plan the task to pick one.</div>
        )}
      </div>
      <button className="link-btn" onClick={() => setCurrentTask(null)}>
        Clear
      </button>
    </div>
  )
}
