import { useEffect, useRef, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Accessory, RewardsState } from '@shared/types'
import { Dog } from '../../../../overlay/src/Dog'
import { useLowFpsAnimations } from '../../../../overlay/src/useLowFpsAnimations'
import '../../../../overlay/src/dog.css'
import './rewards.css'

const SLOTS: { id: Accessory; name: string; level: number }[] = [
  { id: 'hat', name: 'Party hat', level: 2 },
  { id: 'scarf', name: 'Scarf', level: 3 },
  { id: 'glasses', name: 'Glasses', level: 4 },
  { id: 'bowtie', name: 'Bow tie', level: 5 }
]

const pct = (part: number, whole: number) => `${Math.min(100, Math.max(0, (100 * part) / Math.max(1, whole)))}%`

/** Streaks, XP, level and accessories on Home. */
export function RewardsPanel() {
  const [r, setR] = useState<RewardsState | null>(null)
  // The Home pup is decoration: it moves at a low frame rate to save CPU.
  const petRef = useRef<HTMLDivElement>(null)
  useLowFpsAnimations(r !== null, { root: petRef })

  useEffect(() => {
    void window.studypaw.invoke<RewardsState>(IPC.rewards.get).then(setR)
    return window.studypaw.on<RewardsState>(IPC.rewards.changed, setR)
  }, [])

  if (!r) return null

  function toggle(a: Accessory) {
    if (!r) return
    const next = r.equipped.includes(a) ? r.equipped.filter((x) => x !== a) : [...r.equipped, a]
    void window.studypaw.invoke<RewardsState>(IPC.rewards.equip, next).then(setR)
  }

  const inLevel = r.xp - r.levelStartXp
  const levelSize = r.nextLevelXp - r.levelStartXp
  const recentGain = r.lastGain && Date.now() - r.lastGain.at < 12 * 3600_000 ? r.lastGain : undefined
  const nextName = r.nextUnlock && SLOTS.find((s) => s.id === r.nextUnlock!.accessory)?.name

  return (
    <section className="rw" aria-label="Rewards">
      <div className="rw-top">
        <div className="rw-pet" ref={petRef}>
          <Dog mood={r.streakDays >= 3 ? 'happy' : 'idle'} accessories={r.equipped} />
        </div>
        <div className="rw-main">
          <div className="rw-row">
            <span className="rw-level">Level {r.level}</span>
            <span className="rw-xp">
              {inLevel} / {levelSize} XP
            </span>
          </div>
          <div className="rw-bar" role="progressbar" aria-valuemin={0} aria-valuemax={levelSize} aria-valuenow={inLevel} aria-label="Progress to next level">
            <div className="rw-fill" style={{ width: pct(inLevel, levelSize) }} />
          </div>
          {recentGain && (
            <div className="rw-gain">
              +{recentGain.xp} XP · {recentGain.reason}
            </div>
          )}

          <div className="rw-streak">
            <span className="rw-flame">{r.streakDays > 0 ? '🔥' : '🌱'}</span>
            <span>
              <strong>
                {r.streakDays} day{r.streakDays === 1 ? '' : 's'}
              </strong>{' '}
              streak
              <span className="muted">
                {' — '}
                {r.studiedToday ? 'today counts ✓' : r.streakDays > 0 ? 'finish a full session today to keep it' : 'finish a full session to start one'}
              </span>
            </span>
          </div>
        </div>
      </div>

      {r.nextUnlock && nextName ? (
        <div className="rw-next">
          <div className="rw-row">
            <span>
              Next unlock: <strong>{nextName}</strong> at level {r.nextUnlock.level}
            </span>
            <span className="muted">{r.nextUnlock.xpToGo} XP to go</span>
          </div>
          <div className="rw-bar thin">
            <div className="rw-fill" style={{ width: pct(r.xp, r.xp + r.nextUnlock.xpToGo) }} />
          </div>
        </div>
      ) : (
        <div className="rw-next muted">Every accessory unlocked — your pup is very dapper. 🎩</div>
      )}

      <div className="rw-slots">
        {SLOTS.map((slot) => {
          const unlocked = r.unlocked.includes(slot.id)
          const on = r.equipped.includes(slot.id)
          return (
            <button
              key={slot.id}
              className={`rw-slot${on ? ' on' : ''}${unlocked ? '' : ' locked'}`}
              disabled={!unlocked}
              aria-pressed={unlocked ? on : undefined}
              title={unlocked ? (on ? 'Take off' : 'Put on') : `Unlocks at level ${slot.level}`}
              onClick={() => toggle(slot.id)}
            >
              <span className="rw-slot-preview">
                <Dog mood="idle" accessories={unlocked ? [slot.id] : []} still />
                {!unlocked && <span className="rw-lock">🔒</span>}
              </span>
              <span className="rw-slot-name">{slot.name}</span>
              <span className="rw-slot-state">{unlocked ? (on ? 'Wearing' : 'Put on') : `Level ${slot.level}`}</span>
            </button>
          )
        })}
      </div>
      <p className="rw-help muted">
        XP: 1 per focused minute, +5 for a full session, +10 per correct quiz answer.
      </p>
    </section>
  )
}
