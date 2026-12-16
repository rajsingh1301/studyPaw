import { useState } from 'react'
import { errorMessage } from './useTasks'

export interface TaskFormValues {
  title: string
  notes: string
  dueDate: string
}

/** Add/edit form for a task. */
export function TaskForm({
  initial = { title: '', notes: '', dueDate: '' },
  submitLabel,
  onSubmit,
  onCancel
}: {
  initial?: TaskFormValues
  submitLabel: string
  onSubmit: (values: TaskFormValues) => Promise<void>
  onCancel?: () => void
}) {
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="task-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!values.title.trim()) return
        setBusy(true)
        setError(null)
        try {
          await onSubmit(values)
          if (!onCancel) setValues({ title: '', notes: '', dueDate: '' })
        } catch (err) {
          setError(errorMessage(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <input
        className="task-input"
        placeholder="What do you need to study?"
        value={values.title}
        maxLength={200}
        onChange={(e) => setValues({ ...values, title: e.target.value })}
        autoFocus={Boolean(onCancel)}
      />
      <textarea
        className="task-input"
        placeholder="Notes (chapters, topics, what the exam covers…)"
        rows={2}
        value={values.notes}
        maxLength={4000}
        onChange={(e) => setValues({ ...values, notes: e.target.value })}
      />
      <div className="task-form-row">
        <label className="muted">
          Due{' '}
          <input
            type="date"
            className="task-input"
            value={values.dueDate}
            onChange={(e) => setValues({ ...values, dueDate: e.target.value })}
          />
        </label>
        <span className="spacer" />
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy || !values.title.trim()}>
          {submitLabel}
        </button>
      </div>
      {error && <p className="plan-error">{error}</p>}
    </form>
  )
}
