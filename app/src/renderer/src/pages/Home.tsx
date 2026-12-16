import { TimerPanel } from '../components/timer/TimerPanel'
import { CurrentTaskBar } from '../components/tasks/CurrentTaskBar'

export function Home() {
  return (
    <section>
      <h2>Home</h2>
      <TimerPanel />
      <div className="home-current">
        <CurrentTaskBar />
      </div>
    </section>
  )
}
