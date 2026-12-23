import { useEffect, useState, type ReactNode } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings } from '@shared/settings'
import { Home } from './pages/Home'
import { Tasks } from './pages/Tasks'
import { SettingsPage } from './pages/Settings'
import { Report } from './pages/Report'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Onboarding } from './components/onboarding/Onboarding'

const icon = (d: string): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)

const PAGES = {
  home: { label: 'Home', icon: icon('M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'), component: Home },
  tasks: { label: 'Tasks', icon: icon('M9 11l2 2 4-4M5 4h14v16H5z'), component: Tasks },
  report: { label: 'Report', icon: icon('M4 20V10M10 20V4M16 20v-7M22 20H2'), component: Report },
  settings: {
    label: 'Settings',
    icon: icon('M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4'),
    component: SettingsPage
  }
} as const

type PageKey = keyof typeof PAGES

export function App() {
  const [page, setPage] = useState<PageKey>('home')
  const Page = PAGES[page].component
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<Settings>(IPC.settings.get).then(setSettings)
    return window.studypaw.on<Settings>(IPC.settings.changed, setSettings)
  }, [])

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <h1 className="brand">
          <svg className="brand-paw" viewBox="0 0 24 24" aria-hidden>
            <ellipse cx="12" cy="16" rx="5.2" ry="4.4" />
            <ellipse cx="5.2" cy="10.2" rx="2.2" ry="2.8" />
            <ellipse cx="9.4" cy="6.2" rx="2.2" ry="2.9" />
            <ellipse cx="14.6" cy="6.2" rx="2.2" ry="2.9" />
            <ellipse cx="18.8" cy="10.2" rx="2.2" ry="2.8" />
          </svg>
          StudyPaw
        </h1>
        {(Object.keys(PAGES) as PageKey[]).map((key) => (
          <button
            key={key}
            className={key === page ? 'nav-item active' : 'nav-item'}
            aria-current={key === page ? 'page' : undefined}
            onClick={() => setPage(key)}
          >
            {PAGES[key].icon}
            <span className="nav-label">{PAGES[key].label}</span>
          </button>
        ))}
        <div className="sidebar-foot">v{__APP_VERSION__}</div>
      </nav>
      <main className="content">
        {/* Keyed by page so a crash on one page doesn't stick when you switch. */}
        <ErrorBoundary key={page}>
          <Page />
        </ErrorBoundary>
      </main>
      {settings && !settings.ui.onboarded && <Onboarding settings={settings} />}
    </div>
  )
}
