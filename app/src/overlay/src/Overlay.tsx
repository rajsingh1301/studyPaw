import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { PetMood } from '@shared/types'

// Placeholder: the pet overlay (feature 2). Owned folder: app/src/overlay
export function Overlay() {
  const [mood, setMood] = useState<PetMood>('idle')

  useEffect(() => window.studypaw.on<PetMood>(IPC.pet.setMood, setMood), [])

  return <div data-mood={mood} />
}
