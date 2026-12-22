import { useEffect } from 'react'

/**
 * Run this window's CSS animations at a low frame rate while `active`.
 *
 * Any running CSS animation makes Chromium draw 60 frames a second, and in the
 * transparent, always-on-top pet window that was most of StudyPaw's CPU use
 * during study. The calm moods (breathing, blinking, a lazy tail) look the same
 * at ~8 frames a second, so their animations are paused and stepped forward by
 * hand: nothing is drawn between steps. Lively moods keep running smoothly.
 */
export function useLowFpsAnimations(active: boolean, fps = 8): void {
  useEffect(() => {
    if (!active) return
    const stepMs = 1000 / fps
    const id = setInterval(() => {
      for (const anim of document.getAnimations()) {
        if (anim.playState === 'running') anim.pause()
        anim.currentTime = (Number(anim.currentTime) || 0) + stepMs
      }
    }, stepMs)
    return () => {
      clearInterval(id)
      for (const anim of document.getAnimations()) if (anim.playState === 'paused') anim.play()
    }
  }, [active, fps])
}
