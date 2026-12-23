import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import { SessionView } from '../components/report/SessionView'
import { WeekView } from '../components/report/WeekView'
import { LearningView } from '../components/report/LearningView'
import '../components/report/report.css'

export function Report() {
  const [tab, setTab] = useState<'session' | 'week' | 'learning'>('session')
  // Bumped whenever a session summary is saved or updated, to reload the data.
  const [version, setVersion] = useState(0)

  useEffect(() => window.studypaw.on(IPC.report.changed, () => setVersion((v) => v + 1)), [])

  return (
    <section>
      <h2>Report</h2>
      <div className="rp-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'session'} className={tab === 'session' ? 'rp-tab active' : 'rp-tab'} onClick={() => setTab('session')}>
          Session
        </button>
        <button role="tab" aria-selected={tab === 'week'} className={tab === 'week' ? 'rp-tab active' : 'rp-tab'} onClick={() => setTab('week')}>
          This week
        </button>
        <button role="tab" aria-selected={tab === 'learning'} className={tab === 'learning' ? 'rp-tab active' : 'rp-tab'} onClick={() => setTab('learning')}>
          Learning 🌱
        </button>
      </div>
      {tab === 'session' ? <SessionView version={version} /> : tab === 'week' ? <WeekView version={version} /> : <LearningView version={version} />}
    </section>
  )
}
