import { useState } from 'react'
import { IPC } from '@shared/ipc'
import type { NewTask } from '@shared/types'
import { NotionCard } from '../components/notion/NotionCard'
import { CurrentTaskBar } from '../components/tasks/CurrentTaskBar'
import { TaskForm } from '../components/tasks/TaskForm'
import { TaskItem } from '../components/tasks/TaskItem'
import { useTasks } from '../components/tasks/useTasks'
import '../components/timer/timer.css'
import '../components/tasks/tasks.css'

export function Tasks() {
  const { tasks, current } = useTasks()
  const [showDone, setShowDone] = useState(false)

  if (!tasks) return <p>Loading…</p>

  const open = tasks.filter((t) => t.status !== 'done')
  const done = tasks.filter((t) => t.status === 'done')
  // Soonest due first, undated last.
  open.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))

  return (
    <section>
      <h2>Tasks</h2>
      <NotionCard />
      <CurrentTaskBar />

      <TaskForm
        submitLabel="Add task"
        onSubmit={async (v) => {
          const input: NewTask = { title: v.title, notes: v.notes, ...(v.dueDate ? { dueDate: v.dueDate } : {}) }
          await window.studypaw.invoke(IPC.tasks.create, input)
        }}
      />

      {open.length === 0 ? (
        <p className="muted">No tasks yet. Add what you're studying above.</p>
      ) : (
        <ul className="task-list">
          {open.map((t) => (
            <TaskItem key={t.id} task={t} current={current} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <>
          <h3 className="done-heading">
            <button className="link-btn" onClick={() => setShowDone(!showDone)}>
              {showDone ? 'Hide' : 'Show'} done ({done.length})
            </button>
          </h3>
          {showDone && (
            <ul className="task-list">
              {done.map((t) => (
                <TaskItem key={t.id} task={t} current={current} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
