import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'
import '../timer/timer.css'

type Escalation = Settings['escalation']

const FIELDS: { key: keyof Escalation; label: string; unit: string; min: number; max: number }[] = [
  { key: 'suspiciousAfterSec', label: 'Suspicious after', unit: 's', min: 1, max: 600 },
  { key: 'frowningAfterSec', label: 'Frowning after', unit: 's', min: 1, max: 600 },
  { key: 'growlingAfterSec', label: 'Growling after', unit: 's', min: 1, max: 600 },
  { key: 'barkingAfterSec', label: 'Barking after', unit: 's', min: 1, max: 600 },
  { key: 'barkRepeatSec', label: 'Bark again every', unit: 's', min: 3, max: 300 },
  { key: 'calmStepSec', label: 'Calm down one step every', unit: 's', min: 1, max: 30 },
  { key: 'focusWagMinutes', label: 'Happy wag every (0 = never)', unit: 'min of focus', min: 0, max: 120 }
]

export function EscalationSettings({ settings }: { settings: Settings }) {
  const [draft, setDraft] = useState<Escalation>(settings.escalation)
  const [saved, setSaved] = useState(false)

  useEffect(() => setDraft(settings.escalation), [settings.escalation])

  const inRange = FIELDS.every(({ key, min, max }) => Number.isInteger(draft[key]) && draft[key] >= min && draft[key] <= max)
  const ordered =
    draft.suspiciousAfterSec < draft.frowningAfterSec &&
    draft.frowningAfterSec < draft.growlingAfterSec &&
    draft.growlingAfterSec < draft.barkingAfterSec
  const dirty = FIELDS.some(({ key }) => draft[key] !== settings.escalation[key])

  async function save() {
    const patch: SettingsPatch = { escalation: draft }
    await window.studypaw.invoke(IPC.settings.set, patch)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <fieldset className="timer-settings">
      <legend>When you get distracted</legend>
      <p className="muted">Seconds since you switched to a distracting window. The pup starts out watching.</p>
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
        <button className="btn primary" disabled={!inRange || !ordered || !dirty} onClick={() => void save()}>
          Save
        </button>
        <button
          className="btn"
          onClick={() =>
            setDraft({
              suspiciousAfterSec: 5,
              frowningAfterSec: 10,
              growlingAfterSec: 15,
              barkingAfterSec: 20,
              barkRepeatSec: 10,
              calmStepSec: 2,
              focusWagMinutes: 10
            })
          }
        >
          Defaults
        </button>
        {saved && <span className="muted">Saved ✓</span>}
        {!inRange && <span className="timer-settings-error">Use whole numbers in range.</span>}
        {inRange && !ordered && <span className="timer-settings-error">Times must go up: suspicious &lt; frowning &lt; growling &lt; barking.</span>}
      </div>
    </fieldset>
  )
}
