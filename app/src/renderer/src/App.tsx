import { useState } from 'react'
import { Home } from './pages/Home'
import { Tasks } from './pages/Tasks'
import { SettingsPage } from './pages/Settings'
import { Report } from './pages/Report'

const PAGES = {
  home: { label: 'Home', component: Home },
  tasks: { label: 'Tasks', component: Tasks },
  report: { label: 'Report', component: Report },
  settings: { label: 'Settings', component: SettingsPage }
} as const

type PageKey = keyof typeof PAGES

export function App() {
  const [page, setPage] = useState<PageKey>('home')
  const Page = PAGES[page].component

  return (
    <div className="app">
      <nav className="sidebar">
        <h1 className="brand">🐾 StudyPaw</h1>
        {(Object.keys(PAGES) as PageKey[]).map((key) => (
          <button
            key={key}
            className={key === page ? 'nav-item active' : 'nav-item'}
            onClick={() => setPage(key)}
          >
            {PAGES[key].label}
          </button>
        ))}
      </nav>
      <main className="content">
        <Page />
      </main>
    </div>
  )
}
