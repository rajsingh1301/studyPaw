import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '@shared/settings'
import type { ClassifiedWindow } from '@shared/types'
import './detection.css'

type Detection = Settings['detection']

function save(detection: Partial<Detection>): void {
  const patch: SettingsPatch = { detection }
  void window.studypaw.invoke(IPC.settings.set, patch)
}

function ListEditor({
  label,
  hint,
  items,
  kind,
  onChange
}: {
  label: string
  hint: string
  items: string[]
  kind: 'allow' | 'block' | 'ask'
  onChange: (items: string[]) => void
}) {
  const [draft, setDraft] = useState('')

  function add() {
    const term = draft.trim()
    if (!term) return
    if (!items.some((i) => i.toLowerCase() === term.toLowerCase())) onChange([...items, term])
    setDraft('')
  }

  return (
    <div className="det-list">
      <div className="det-list-head">
        <strong>{label}</strong> <small className="muted">{hint}</small>
      </div>
      <div className="det-chips">
        {items.map((item) => (
          <span key={item} className={`det-chip det-chip-${kind}`}>
            {item}
            <button aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((i) => i !== item))}>
              ×
            </button>
          </span>
        ))}
        {items.length === 0 && <span className="muted">Empty</span>}
      </div>
      <form
        className="det-add"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input value={draft} placeholder="Add a word or site name…" onChange={(e) => setDraft(e.target.value)} />
        <button className="btn small" type="submit" disabled={!draft.trim()}>
          Add
        </button>
      </form>
    </div>
  )
}

const BADGE: Record<ClassifiedWindow['classification'], string> = {
  focus: 'Focus',
  distraction: 'Distraction',
  unknown: 'Unknown'
}

function DebugPanel({ enabled }: { enabled: boolean }) {
  const [current, setCurrent] = useState<ClassifiedWindow | null>(null)

  useEffect(() => window.studypaw.on<ClassifiedWindow>(IPC.detection.classified, setCurrent), [])

  return (
    <details className="det-debug" open>
      <summary>Debug: live active window</summary>
      {!enabled && <p className="muted">Detection is off.</p>}
      {enabled && !current && <p className="muted">Detection runs during study phases. Start the timer to see live readings.</p>}
      {enabled && current && (
        <dl className="det-live">
          <dt>App</dt>
          <dd>{current.window.app || '—'}</dd>
          <dt>Title</dt>
          <dd>{current.window.title || <span className="muted">(empty — on macOS, allow Screen Recording)</span>}</dd>
          <dt>Verdict</dt>
          <dd>
            <span className={`det-badge det-badge-${current.classification}`}>{BADGE[current.classification]}</span>{' '}
            <small className="muted">via {current.source}</small>
          </dd>
          <dt>Seen</dt>
          <dd>{new Date(current.window.timestamp).toLocaleTimeString()}</dd>
        </dl>
      )}
    </details>
  )
}

export function DetectionSettings({ settings }: { settings: Settings }) {
  const d = settings.detection

  return (
    <fieldset className="section">
      <legend>Distraction detection</legend>

      <label className="row">
        <span>Watch the active window</span>
        <input type="checkbox" checked={d.enabled} onChange={(e) => save({ enabled: e.target.checked })} />
      </label>
      <label className="row">
        <span>
          Ask AI about titles on neither list
          <small className="muted"> — only the window title is sent</small>
        </span>
        <input type="checkbox" checked={d.useAi} onChange={(e) => save({ useAi: e.target.checked })} />
      </label>

      <ListEditor
        label="Blocklist"
        hint="counts as distraction"
        kind="block"
        items={d.blocklist}
        onChange={(blocklist) => save({ blocklist })}
      />
      <ListEditor
        label="Ask AI"
        hint="could be study or not — the AI decides from the title (distraction if AI is off)"
        kind="ask"
        items={d.ambiguous}
        onChange={(ambiguous) => save({ ambiguous })}
      />
      <ListEditor
        label="Allowlist"
        hint="counts as study"
        kind="allow"
        items={d.allowlist}
        onChange={(allowlist) => save({ allowlist })}
      />
      <p className="muted det-help">
        Matches whole words in the window title or app name, ignoring case. In apps other than web browsers, the
        allowlist wins; otherwise "Ask AI" comes before the blocklist. Titles on no list are also sent to the AI. Only
        the window title and your current task's title are ever sent.
      </p>
      <button
        className="btn small"
        onClick={() =>
          save({
            blocklist: DEFAULT_SETTINGS.detection.blocklist,
            allowlist: DEFAULT_SETTINGS.detection.allowlist,
            ambiguous: DEFAULT_SETTINGS.detection.ambiguous
          })
        }
      >
        Reset lists to defaults
      </button>

      {settings.ui.developerMode && <DebugPanel enabled={d.enabled} />}
    </fieldset>
  )
}
