import { IPC } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'

function save(ui: Partial<Settings['ui']>): void {
  const patch: SettingsPatch = { ui }
  void window.studypaw.invoke(IPC.settings.set, patch)
}

/** Developer mode and onboarding replay. */
export function AdvancedSettings({ settings }: { settings: Settings }) {
  return (
    <fieldset className="section">
      <legend>Advanced</legend>
      <label className="row">
        <span>
          Developer mode
          <small className="muted"> — shows debug panels (pet mood preview, live window detection)</small>
        </span>
        <input type="checkbox" checked={settings.ui.developerMode} onChange={(e) => save({ developerMode: e.target.checked })} />
      </label>
      <div className="row">
        <span>Welcome tour</span>
        <button className="btn small" onClick={() => save({ onboarded: false })}>
          Show again
        </button>
      </div>
    </fieldset>
  )
}
