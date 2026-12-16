import { TimerPanel } from '../components/timer/TimerPanel'
import { CurrentTaskBar } from '../components/tasks/CurrentTaskBar'
import { StudyOverrideButton } from '../components/override/StudyOverrideButton'
import { RewardsPanel } from '../components/rewards/RewardsPanel'
import { PermissionNotice } from '../components/detection/PermissionNotice'

export function Home() {
  return (
    <section>
      <h2>Home</h2>
      <PermissionNotice />
      <TimerPanel />
      <StudyOverrideButton />
      <div className="home-current">
        <CurrentTaskBar />
      </div>
      <RewardsPanel />
    </section>
  )
}
