import { useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'
import type { PetMood } from '@shared/types'
import { Dog } from '../../../../overlay/src/Dog'
import { NotionCard } from '../notion/NotionCard'
import '../../../../overlay/src/dog.css'
import './onboarding.css'

type Corner = Settings['pet']['corner']
type Timer = Settings['timer']

const STEPS = ['Welcome', 'Timer', 'Pet', 'Tasks', 'Privacy'] as const
const PRIVACY_STEP = STEPS.indexOf('Privacy')

const PRESETS: { name: string; timer: Timer }[] = [
  { name: 'Classic 25 / 5', timer: { studyMinutes: 25, breakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 4 } },
  { name: 'Deep work 50 / 10', timer: { studyMinutes: 50, breakMinutes: 10, longBreakMinutes: 30, sessionsBeforeLongBreak: 3 } },
  { name: 'Short bursts 15 / 3', timer: { studyMinutes: 15, breakMinutes: 3, longBreakMinutes: 10, sessionsBeforeLongBreak: 4 } }
]

const TIMER_FIELDS: { key: keyof Timer; label: string; min: number; max: number }[] = [
  { key: 'studyMinutes', label: 'Study (min)', min: 1, max: 180 },
  { key: 'breakMinutes', label: 'Break (min)', min: 1, max: 60 },
  { key: 'longBreakMinutes', label: 'Long break (min)', min: 1, max: 120 },
  { key: 'sessionsBeforeLongBreak', label: 'Sessions before long break', min: 1, max: 12 }
]

const CORNERS: { id: Corner; label: string }[] = [
  { id: 'topLeft', label: 'Top left' },
  { id: 'topRight', label: 'Top right' },
  { id: 'bottomLeft', label: 'Bottom left' },
  { id: 'bottomRight', label: 'Bottom right' }
]

function save(patch: SettingsPatch): Promise<unknown> {
  return window.studypaw.invoke(IPC.settings.set, patch)
}

/** First-run setup: welcome → timer → pet corner → tasks (Notion, optional) → privacy. */
export function Onboarding({ settings }: { settings: Settings }) {
  const [step, setStep] = useState(0)
  const [timer, setTimer] = useState<Timer>(settings.timer)
  const [corner, setCorner] = useState<Corner>(settings.pet.corner)
  const [useAi, setUseAi] = useState(settings.detection.useAi)

  const timerValid = TIMER_FIELDS.every(({ key, min, max }) => Number.isInteger(timer[key]) && timer[key] >= min && timer[key] <= max)
  const mood: PetMood = step === 0 ? 'happy' : step === PRIVACY_STEP ? 'idle' : 'watching'

  async function finish() {
    await save({ timer, pet: { corner }, detection: { useAi }, ui: { onboarded: true } })
  }

  return (
    <div className="ob-backdrop" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <div className="ob">
        <ol className="ob-steps" aria-label="Setup steps">
          {STEPS.map((name, i) => (
            <li key={name} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              {name}
            </li>
          ))}
        </ol>

        <div className="ob-pet">
          <Dog mood={mood} accessories={[]} />
        </div>

        {step === 0 && (
          <>
            <h2 id="ob-title">Hi! I'm your study pup. 🐾</h2>
            <ul className="ob-list">
              <li>I sit in a corner of your screen while you study with a Pomodoro timer.</li>
              <li>If you drift to YouTube or social media, I get grumpy — and eventually bark.</li>
              <li>On breaks I ask a question or two about what you just studied.</li>
              <li>Finish sessions to build a streak and earn accessories for me.</li>
            </ul>
          </>
        )}

        {step === 1 && (
          <>
            <h2 id="ob-title">How do you like to study?</h2>
            <div className="ob-presets">
              {PRESETS.map((p) => {
                const on = TIMER_FIELDS.every(({ key }) => p.timer[key] === timer[key])
                return (
                  <button key={p.name} className={on ? 'btn primary' : 'btn'} onClick={() => setTimer(p.timer)}>
                    {p.name}
                  </button>
                )
              })}
            </div>
            <div className="ob-fields">
              {TIMER_FIELDS.map(({ key, label, min, max }) => (
                <label key={key} className="row">
                  <span>{label}</span>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    value={Number.isNaN(timer[key]) ? '' : timer[key]}
                    onChange={(e) => setTimer({ ...timer, [key]: e.target.valueAsNumber })}
                  />
                </label>
              ))}
            </div>
            {!timerValid && <p className="error-text">Use whole numbers in range.</p>}
            <p className="muted">You can change this any time in Settings.</p>
          </>
        )}

        {step === 2 && (
          <>
            <h2 id="ob-title">Where should I sit?</h2>
            <p className="muted">Pick a corner of your screen. I'm small, and clicks go right through me.</p>
            <div className="ob-screen" role="radiogroup" aria-label="Pet corner">
              {CORNERS.map((c) => (
                <button
                  key={c.id}
                  role="radio"
                  aria-checked={corner === c.id}
                  aria-label={c.label}
                  className={`ob-corner ob-${c.id}${corner === c.id ? ' on' : ''}`}
                  onClick={() => setCorner(c.id)}
                >
                  {corner === c.id ? <Dog mood="happy" accessories={[]} /> : <span className="ob-dot" />}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 id="ob-title">Where do you keep your to-dos?</h2>
            <p className="muted">
              If they're in Notion, connect it and I'll bring them in, plan your day and tell you where to stay on screen for each task. Otherwise, add tasks in StudyPaw any time.
            </p>
            <NotionCard compact />
          </>
        )}

        {step === PRIVACY_STEP && (
          <>
            <h2 id="ob-title">Your privacy</h2>
            <div className="ob-privacy">
              <strong>Only window titles and task text leave your PC, sent to Groq and Google Gemini for AI features. No screenshots.</strong>
            </div>
            <ul className="ob-list small">
              <li>Your browsing history and page contents are never read or sent.</li>
              <li>Tasks, reports and progress are stored only on this computer.</li>
              <li>If you connect Notion, I only see the pages you pick, and only read task titles and notes.</li>
            </ul>
            <label className="row">
              <span>
                Use AI features
                <small className="muted"> — planning, quizzes and judging unclear windows</small>
              </span>
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
            </label>
          </>
        )}

        <div className="ob-actions">
          {step === 0 ? (
            <button className="link-btn" onClick={() => void save({ ui: { onboarded: true } })}>
              Skip setup
            </button>
          ) : (
            <button className="btn" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button className="btn primary" disabled={step === 1 && !timerValid} onClick={() => setStep(step + 1)}>
              {step === 0 ? "Let's set up" : 'Next'}
            </button>
          ) : (
            <button className="btn primary" onClick={() => void finish()}>
              Start studying
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
