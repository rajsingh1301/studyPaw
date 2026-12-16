import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'

type TimerSettingsValues = Settings['timer']

const FIELDS: { key: keyof TimerSettingsValues; label: string; unit: string; min: number; max: number }[] = [
  { key: 'studyMinutes', label: 'Study length', unit: 'min', min: 1, max: 180 },
  { key: 'breakMinutes', label: 'Short break', unit: 'min', min: 1, max: 60 },
  { key: 'longBreakMinutes', label: 'Long break', unit: 'min', min: 1, max: 120 },
  { key: 'sessionsBeforeLongBreak', label: 'Sessions before long break', unit: 'sessions', min: 1, max: 12 }
]

export function TimerSettings({ settings }: { settings: Settings }) {
  const [draft, setDraft] = useState<TimerSettingsValues>(settings.timer)
  const [saved, setSaved] = useState(false)

  useEffect(() => setDraft(settings.timer), [settings.timer])

  const valid = FIELDS.every(({ key, min, max }) => Number.isInteger(draft[key]) && draft[key] >= min && draft[key] <= max)
  const dirty = FIELDS.some(({ key }) => draft[key] !== settings.timer[key])

  async function save() {
    const patch: SettingsPatch = { timer: draft }
    await window.studypaw.invoke(IPC.settings.set, patch)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <fieldset className="timer-settings">
      <legend>Pomodoro timer</legend>
      {FIELDS.map(({ key, label, unit, min, max }) => (
        <label key={key} className="timer-settings-row">
          <span>{label}</span>
          <span>
            <input
              type="number"
              min={min}
              max={max}
              step={1}
              value={Number.isNaN(draft[key]) ? '' : draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.valueAsNumber })}
            />{' '}
            {unit}
          </span>
        </label>
      ))}
      <div className="timer-settings-actions">
        <button className="btn primary" disabled={!valid || !dirty} onClick={() => void save()}>
          Save
        </button>
        {saved && <span className="muted">Saved ✓</span>}
        {!valid && <span className="timer-settings-error">Check the values are whole numbers in range.</span>}
      </div>
      <p className="muted">Changes apply from the next phase if a timer is running.</p>
    </fieldset>
  )
}
