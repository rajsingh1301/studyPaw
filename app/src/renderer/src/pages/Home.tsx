import { TimerPanel } from '../components/timer/TimerPanel'
import { CurrentTaskBar } from '../components/tasks/CurrentTaskBar'
import { StudyOverrideButton } from '../components/override/StudyOverrideButton'
import { RewardsPanel } from '../components/rewards/RewardsPanel'
import { PermissionNotice } from '../components/detection/PermissionNotice'
import { AgendaCard } from '../components/agenda/AgendaCard'
import { AllowSuggestions } from '../components/detection/AllowSuggestions'
import { NotionCard } from '../components/notion/NotionCard'
import '../components/detection/detection.css'
import './home.css'

const today = () => new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

/** Home: the timer and what you're on, on the left; today's plan, like a page of your notebook, on the right. */
export function Home() {
  return (
    <section className="home">
      <h2 className="home-date">{today()}</h2>
      <PermissionNotice />
      <div className="home-grid">
        <div className="home-main">
          <TimerPanel />
          <StudyOverrideButton />
          <AllowSuggestions />
          <div className="home-current">
            <CurrentTaskBar />
          </div>
          <RewardsPanel />
        </div>
        <aside className="home-side">
          <AgendaCard />
          <NotionCard compact hideWhenConnected />
        </aside>
      </div>
    </section>
  )
}
