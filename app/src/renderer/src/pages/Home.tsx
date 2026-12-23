import { TimerPanel } from '../components/timer/TimerPanel'
import { CurrentTaskBar } from '../components/tasks/CurrentTaskBar'
import { StudyOverrideButton } from '../components/override/StudyOverrideButton'
import { RewardsPanel } from '../components/rewards/RewardsPanel'
import { PermissionNotice } from '../components/detection/PermissionNotice'
import { AgendaCard } from '../components/agenda/AgendaCard'
import { AllowSuggestions } from '../components/detection/AllowSuggestions'
import '../components/detection/detection.css'
import { NotionCard } from '../components/notion/NotionCard'

export function Home() {
  return (
    <section>
      <h2>Home</h2>
      <PermissionNotice />
      <TimerPanel />
      <StudyOverrideButton />
      <AllowSuggestions />
      <AgendaCard />
      <NotionCard compact hideWhenConnected />
      <div className="home-current">
        <CurrentTaskBar />
      </div>
      <RewardsPanel />
    </section>
  )
}
