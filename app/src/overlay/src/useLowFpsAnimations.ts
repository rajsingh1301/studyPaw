import { useEffect, type RefObject } from 'react'

/**
 * Run CSS animations at a low frame rate while `active`: all of the document's,
 * or only those inside `root`.
 *
 * Any running CSS animation makes Chromium draw 60 frames a second, and the
 * pup's ambient motion (breathing, blinking, a lazy tail) was most of
 * StudyPaw's CPU use. It looks the same at ~8 frames a second, so those
 * animations are paused and stepped forward by hand: nothing is drawn between
 * steps. Lively moods keep running smoothly where the caller says so.
 */
export function useLowFpsAnimations(active: boolean, options: { root?: RefObject<Element | null>; fps?: number } = {}): void {
  const { root, fps = 8 } = options
  useEffect(() => {
    if (!active) return
    const animations = () => root?.current?.getAnimations({ subtree: true }) ?? (root ? [] : document.getAnimations())
    const stepMs = 1000 / fps
    const id = setInterval(() => {
      for (const anim of animations()) {
        if (anim.playState === 'running') anim.pause()
        anim.currentTime = (Number(anim.currentTime) || 0) + stepMs
      }
    }, stepMs)
    return () => {
      clearInterval(id)
      for (const anim of animations()) if (anim.playState === 'paused') anim.play()
    }
  }, [active, fps, root])
}
