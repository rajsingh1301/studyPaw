import { useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings, SettingsPatch } from '@shared/settings'
import type { Accessory, PetMood } from '@shared/types'
import './pet.css'

type PetValues = Settings['pet']

const CORNERS: Record<PetValues['corner'], string> = {
  topLeft: 'Top left',
  topRight: 'Top right',
  bottomLeft: 'Bottom left',
  bottomRight: 'Bottom right'
}

const MOODS: Record<PetMood, string> = {
  idle: 'Idle',
  happy: 'Happy',
  watching: 'Watching',
  suspicious: 'Suspicious',
  frowning: 'Frowning',
  growling: 'Growling',
  barking: 'Barking',
  sleeping: 'Sleeping'
}

const ACCESSORIES: Record<Accessory, string> = {
  hat: 'Hat',
  scarf: 'Scarf',
  glasses: 'Glasses',
  bowtie: 'Bowtie'
}

function save(pet: Partial<PetValues>): void {
  const patch: SettingsPatch = { pet }
  void window.studypaw.invoke(IPC.settings.set, patch)
}

export function PetSettings({ settings }: { settings: Settings }) {
  const pet = settings.pet
  const [previewMood, setPreviewMood] = useState<PetMood>('idle')
  const [previewAcc, setPreviewAcc] = useState<Accessory[]>([])

  function preview(mood: PetMood) {
    setPreviewMood(mood)
    void window.studypaw.invoke(IPC.pet.setMood, mood)
  }

  function toggleAcc(a: Accessory) {
    const next = previewAcc.includes(a) ? previewAcc.filter((x) => x !== a) : [...previewAcc, a]
    setPreviewAcc(next)
    void window.studypaw.invoke(IPC.pet.accessories, next)
  }

  return (
    <fieldset className="section">
      <legend>Pet</legend>

      <label className="row">
        <span>Show pet</span>
        <input type="checkbox" checked={pet.visible} onChange={(e) => save({ visible: e.target.checked })} />
      </label>

      <label className="row">
        <span>
          Always show
          <small className="muted"> — otherwise the pet hides while the timer is stopped</small>
        </span>
        <input
          type="checkbox"
          checked={pet.alwaysShow}
          disabled={!pet.visible}
          onChange={(e) => save({ alwaysShow: e.target.checked })}
        />
      </label>

      <label className="row">
        <span>Corner</span>
        <select value={pet.corner} onChange={(e) => save({ corner: e.target.value as PetValues['corner'] })}>
          {(Object.keys(CORNERS) as PetValues['corner'][]).map((c) => (
            <option key={c} value={c}>
              {CORNERS[c]}
            </option>
          ))}
        </select>
      </label>

      <label className="row">
        <span>Size</span>
        <span className="pet-range">
          <input
            type="range"
            min={100}
            max={300}
            step={10}
            defaultValue={pet.size}
            key={`size-${pet.size}`}
            onPointerUp={(e) => save({ size: e.currentTarget.valueAsNumber })}
            onKeyUp={(e) => save({ size: e.currentTarget.valueAsNumber })}
          />
          <output>{pet.size}px</output>
        </span>
      </label>

      <label className="row">
        <span>Bark volume</span>
        <span className="pet-range">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={pet.visualOnly}
            value={Math.round(pet.barkVolume * 100)}
            onChange={(e) => save({ barkVolume: e.target.valueAsNumber / 100 })}
          />
          <output>{Math.round(pet.barkVolume * 100)}%</output>
        </span>
      </label>

      <label className="row">
        <span>
          Visual-only mode
          <small className="muted"> — no sound, the pup shakes instead</small>
        </span>
        <input type="checkbox" checked={pet.visualOnly} onChange={(e) => save({ visualOnly: e.target.checked })} />
      </label>

      {settings.ui.developerMode && (
      <details className="pet-debug">
        <summary>Debug preview</summary>
        <label className="row">
          <span>Mood</span>
          <select value={previewMood} onChange={(e) => preview(e.target.value as PetMood)}>
            {(Object.keys(MOODS) as PetMood[]).map((m) => (
              <option key={m} value={m}>
                {MOODS[m]}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <span>Accessories</span>
          <span className="pet-acc">
            {(Object.keys(ACCESSORIES) as Accessory[]).map((a) => (
              <label key={a}>
                <input type="checkbox" checked={previewAcc.includes(a)} onChange={() => toggleAcc(a)} />{' '}
                {ACCESSORIES[a]}
              </label>
            ))}
          </span>
        </div>
        <p className="muted">
          Preview only — the pet's real mood and accessories will override these. While the timer is stopped the pet
          is hidden, so turn on "Always show" to preview.
        </p>
      </details>
      )}
    </fieldset>
  )
}
