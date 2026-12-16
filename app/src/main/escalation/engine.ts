import { randomUUID } from 'node:crypto'
import type { Settings } from '@shared/settings'
import type { ClassifiedWindow, DistractionEvent, PetMood, TimerPhase } from '@shared/types'

export type EscalationConfig = Settings['escalation']

export interface EscalationCallbacks {
  mood(mood: PetMood): void
  distractionStarted(event: DistractionEvent): void
  distractionEnded(event: DistractionEvent): void
}

/** Mood ladder while distracted; index = level. Level 0 = calm. */
const LADDER: PetMood[] = ['idle', 'watching', 'suspicious', 'frowning', 'growling', 'barking']
const BARK_BURST_MS = 3000
const HAPPY_MS = 3000

const rank = (m: PetMood) => Math.max(0, LADDER.indexOf(m))

/**
 * Turns "is the user distracted right now?" into pet moods during study.
 *
 * Distracted for:  0-5s watching, 5-10s suspicious, 10-15s frowning,
 *                  15-20s growling, 20s+ barking (a 3s bark burst every
 *                  barkRepeatSec, growling in between). Times come from config.
 * Back to focus:   one step down every calmStepSec, then a happy wag
 *                  (if it got past "watching"), then idle.
 * Long focus:      a happy wag every focusWagMinutes.
 * Outside study:   sleeping on breaks and while paused, idle otherwise; any open distraction ends.
 *
 * "unknown" windows count as focus (benefit of the doubt).
 */
export class EscalationEngine {
  private active = false
  private sessionId = ''
  private mood: PetMood = 'idle'
  /** Current ladder level (0-5). */
  private level = 0
  private open: { event: DistractionEvent; since: number } | null = null
  private nextCalmAt = 0
  private happyUntil = 0
  private focusSince = 0
  /** Highest level of the last distraction, to decide on the happy wag. */
  private lastPeak = 0

  constructor(
    private config: EscalationConfig,
    private cb: EscalationCallbacks,
    private now: () => number = Date.now
  ) {}

  getMood(): PetMood {
    return this.mood
  }

  setConfig(config: EscalationConfig): void {
    this.config = config
  }

  setPhase(phase: TimerPhase, sessionId: string, from?: TimerPhase): void {
    const now = this.now()
    if (phase === 'study') {
      this.sessionId = sessionId
      this.active = true
      if (from !== 'paused') {
        this.level = 0
        this.happyUntil = 0
      }
      this.focusSince = now
      this.nextCalmAt = now + this.config.calmStepSec * 1000
      this.tick()
      return
    }
    // Leaving study: close any open distraction, settle the pet.
    if (this.open) this.endDistraction(now, false)
    this.active = false
    this.level = 0
    this.happyUntil = 0
    // Breaks and pauses: the pup sleeps, which also shows it isn't watching right now.
    this.setMood(phase === 'break' || phase === 'longBreak' || phase === 'paused' ? 'sleeping' : 'idle')
  }

  onClassified(cw: ClassifiedWindow): void {
    if (!this.active) return
    const now = this.now()
    const distracted = cw.classification === 'distraction'

    if (distracted && !this.open) {
      // Resume from the current level if still calming down from a previous distraction.
      const since = now - this.startOfLevel(Math.max(1, this.level))
      const event: DistractionEvent = {
        id: randomUUID(),
        sessionId: this.sessionId,
        window: cw.window,
        startedAt: now,
        peakMood: 'watching',
        overridden: false
      }
      this.open = { event, since }
      this.happyUntil = 0
      this.cb.distractionStarted({ ...event })
    } else if (!distracted && this.open) {
      this.endDistraction(now, cw.source === 'override')
    }
    this.tick()
  }

  /**
   * "This is for study": calm down instantly. Ends an open distraction as
   * overridden and shows a happy wag. Returns the id of the distraction it ended.
   */
  forgive(): string | undefined {
    if (!this.active) return undefined
    const now = this.now()
    const endedId = this.open?.event.id
    if (this.open) this.endDistraction(now, true)
    this.level = 0
    this.focusSince = now
    this.happyUntil = now + HAPPY_MS
    this.setMood('happy')
    return endedId
  }

  /** A happy wag for `ms` (e.g. at the start of a session on a good streak), unless distracted. */
  cheer(ms: number): void {
    if (!this.active || this.open || this.level > 0 || ms <= 0) return
    this.happyUntil = Math.max(this.happyUntil, this.now() + ms)
    this.setMood('happy')
  }

  /** Call about twice a second. */
  tick(): void {
    if (!this.active) return
    const now = this.now()

    if (this.open) {
      this.level = this.levelFor(now - this.open.since)
      const mood = LADDER[this.level]!
      if (rank(mood) > rank(this.open.event.peakMood)) this.open.event.peakMood = mood
      this.setMood(mood)
      return
    }

    if (this.level > 0) {
      if (now >= this.nextCalmAt) {
        this.level -= 1
        this.nextCalmAt = now + this.config.calmStepSec * 1000
        if (this.level === 0) {
          this.focusSince = now
          if (this.lastPeak >= rank('suspicious')) this.happyUntil = now + HAPPY_MS
        }
      }
      this.setMood(this.level > 0 ? LADDER[this.level]! : now < this.happyUntil ? 'happy' : 'idle')
      return
    }

    // Calm and focused: occasional happy wag.
    const wagMs = this.config.focusWagMinutes * 60_000
    if (wagMs > 0 && now - this.focusSince >= wagMs) {
      this.focusSince = now
      this.happyUntil = now + HAPPY_MS
    }
    this.setMood(now < this.happyUntil ? 'happy' : 'idle')
  }

  private endDistraction(now: number, overridden: boolean): void {
    if (!this.open) return
    const event: DistractionEvent = { ...this.open.event, endedAt: now, overridden }
    this.lastPeak = rank(event.peakMood)
    this.open = null
    this.nextCalmAt = now + this.config.calmStepSec * 1000
    this.cb.distractionEnded(event)
  }

  /** Seconds (as ms) into a distraction at which a level begins. */
  private startOfLevel(level: number): number {
    const c = this.config
    const starts = [0, 0, c.suspiciousAfterSec, c.frowningAfterSec, c.growlingAfterSec, c.barkingAfterSec]
    return (starts[level] ?? 0) * 1000
  }

  private levelFor(elapsedMs: number): number {
    const c = this.config
    const s = elapsedMs / 1000
    if (s < c.suspiciousAfterSec) return 1
    if (s < c.frowningAfterSec) return 2
    if (s < c.growlingAfterSec) return 3
    if (s < c.barkingAfterSec) return 4
    const intoBarking = elapsedMs - c.barkingAfterSec * 1000
    return intoBarking % (c.barkRepeatSec * 1000) < BARK_BURST_MS ? 5 : 4
  }

  private setMood(mood: PetMood): void {
    if (mood === this.mood) return
    this.mood = mood
    this.cb.mood(mood)
  }
}
