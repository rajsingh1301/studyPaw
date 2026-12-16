import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings } from '@shared/types'
import { DetectionSettings } from '../components/detection/DetectionSettings'

export function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<Settings>(IPC.settings.get).then(setSettings)
    return window.studypaw.on<Settings>(IPC.settings.changed, setSettings)
  }, [])

  if (!settings) return <p>Loading…</p>

  return (
    <section>
      <h2>Settings</h2>
      <DetectionSettings settings={settings} />
      <p className="muted">Editable settings coming soon. Current values:</p>
      <pre className="code">{JSON.stringify(settings, null, 2)}</pre>
    </section>
  )
}
