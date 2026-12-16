import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings } from '@shared/types'
import { TimerSettings } from '../components/timer/TimerSettings'
import '../components/timer/timer.css'
import { PetSettings } from '../components/pet/PetSettings'
import { DetectionSettings } from '../components/detection/DetectionSettings'
import { EscalationSettings } from '../components/escalation/EscalationSettings'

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
      <TimerSettings settings={settings} />
      <PetSettings settings={settings} />
      <DetectionSettings settings={settings} />
      <EscalationSettings settings={settings} />
    </section>
  )
}
