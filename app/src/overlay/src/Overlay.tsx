import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { Settings } from '@shared/settings'
import type { Accessory, PetMood, PetSpeech } from '@shared/types'
import { Dog } from './Dog'
import { playBark } from './bark'
import { useLowFpsAnimations } from './useLowFpsAnimations'
import './dog.css'
import './overlay.css'

const BARK_INTERVAL_MS = 2000
/** Moods with only slow, ambient motion: drawn at a low frame rate to save CPU. */
const CALM_MOODS: ReadonlySet<PetMood> = new Set(['idle', 'watching', 'sleeping'])

export function Overlay() {
  const [mood, setMood] = useState<PetMood>('idle')
  const [accessories, setAccessories] = useState<Accessory[]>([])
  const [pet, setPet] = useState<Settings['pet'] | null>(null)
  const [speech, setSpeech] = useState<PetSpeech | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<Settings>(IPC.settings.get).then((s) => setPet(s.pet))
    const offs = [
      window.studypaw.on<PetMood>(IPC.pet.setMood, setMood),
      window.studypaw.on<Accessory[]>(IPC.pet.accessories, setAccessories),
      window.studypaw.on<Settings>(IPC.settings.changed, (s) => setPet(s.pet)),
      window.studypaw.on<PetSpeech | null>(IPC.pet.say, setSpeech)
    ]
    return () => offs.forEach((off) => off())
  }, [])

  useLowFpsAnimations(CALM_MOODS.has(mood))

  const barking = mood === 'barking'
  const visualOnly = pet?.visualOnly ?? false
  const volume = pet?.barkVolume ?? 0

  // Bark on entering "barking", then every couple of seconds while it lasts.
  useEffect(() => {
    if (!barking || visualOnly || volume <= 0) return
    playBark(volume)
    const id = setInterval(() => playBark(volume), BARK_INTERVAL_MS)
    return () => clearInterval(id)
  }, [barking, visualOnly, volume])

  const petBox = speech && pet ? { width: pet.size, height: pet.size } : undefined
  return (
    <div className={speech ? `pet-stage talking side-${speech.side}` : 'pet-stage'}>
      {speech && (
        <div className="say" role="status">
          {speech.text}
        </div>
      )}
      <div className={`overlay${barking && visualOnly ? ' overlay-shake' : ''}`} style={petBox}>
        <Dog mood={mood} accessories={accessories} />
        <div className={`bubble${barking ? ' show' : ''}`} aria-hidden={!barking}>
          WOOF!
        </div>
        <div className={`zzz${mood === 'sleeping' ? ' show' : ''}`} aria-hidden>
          <span>z</span>
          <span>z</span>
          <span>Z</span>
        </div>
      </div>
    </div>
  )
}
