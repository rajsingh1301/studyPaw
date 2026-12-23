import { useState } from 'react'
import { IPC } from '@shared/ipc'
import type { CurrentTask, Task, TaskUpdate } from '@shared/types'
import { PlanPanel } from './PlanPanel'
import { TaskForm } from './TaskForm'
import { errorMessage, setCurrentTask } from './useTasks'

function dueLabel(dueDate?: string): { text: string; overdue: boolean } | null {
  if (!dueDate) return null
  const today = new Date().toISOString().slice(0, 10)
  const date = new Date(`${dueDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  if (dueDate === today) return { text: 'Due today', overdue: false }
  return { text: `Due ${date}`, overdue: dueDate < today }
}

export function TaskItem({ task, current }: { task: Task; current: CurrentTask }) {
  const [editing, setEditing] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const done = task.status === 'done'
  const fromNotion = task.source === 'notion'
  const isCurrent = current.taskId === task.id
  const due = dueLabel(task.dueDate)

  async function run(fn: () => Promise<unknown>) {
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  const update = (change: TaskUpdate) => run(() => window.studypaw.invoke(IPC.tasks.update, task.id, change))

  if (editing) {
    return (
      <li className="task editing">
        <TaskForm
          initial={{ title: task.title, notes: task.notes, dueDate: task.dueDate ?? '' }}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            await window.studypaw.invoke(IPC.tasks.update, task.id, { title: v.title, notes: v.notes, dueDate: v.dueDate })
            setEditing(false)
          }}
        />
      </li>
    )
  }

  return (
    <li className={`task${done ? ' done' : ''}${isCurrent ? ' current' : ''}`}>
      <div className="task-row">
        <input
          type="checkbox"
          className="task-check"
          title={done ? 'Mark as not done' : 'Mark done'}
          checked={done}
          onChange={() =>
            void (done ? update({ status: 'todo' }) : run(() => window.studypaw.invoke(IPC.tasks.markDone, task.id)))
          }
        />
        <div className="task-body">
          <div className="task-title">
            <span className={isCurrent ? 'task-title-text hl-text' : 'task-title-text'}>{task.title}</span>
            {fromNotion && <span className="source-badge">Notion{task.listName ? ` · ${task.listName}` : ''}</span>}

          </div>
          {task.notes && <div className="task-notes">{task.notes}</div>}
          {due && <span className={due.overdue && !done ? 'due overdue' : 'due'}>{due.text}</span>}
        </div>
        <div className="task-actions">
          {!done &&
            (isCurrent ? (
              <button className="btn" onClick={() => setCurrentTask(null)}>
                Unset current
              </button>
            ) : (
              <button className="btn" onClick={() => setCurrentTask(task.id, null)}>
                Set as current
              </button>
            ))}
          {!done && (
            <button className="btn" onClick={() => setPlanOpen(!planOpen)}>
              {planOpen ? 'Hide plan' : 'Plan'}
            </button>
          )}
          {fromNotion ? (
            task.url && (
              <button className="btn" onClick={() => void window.studypaw.invoke(IPC.notion.open, task.url)}>
                Open in Notion
              </button>
            )
          ) : (
            <button className="btn" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          {fromNotion ? null : confirmDelete ? (
            <>
              <button
                className="btn danger"
                onClick={() => void run(() => window.studypaw.invoke(IPC.tasks.delete, task.id))}
              >
                Delete?
              </button>
              <button className="btn" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {error && <p className="plan-error">{error}</p>}
      {planOpen && !done && <PlanPanel task={task} current={current} />}
    </li>
  )
}
