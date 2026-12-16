// Bark sound. Uses assets/bark.mp3 when that file exists (resolved at build
// time via import.meta.glob, which yields nothing if it's missing), otherwise
// a synthesized two-note "woof" beep.

const files = import.meta.glob('../assets/bark.mp3', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>

const barkUrl: string | undefined = Object.values(files)[0]

let ctx: AudioContext | null = null

function beepWoof(volume: number): void {
  ctx ??= new AudioContext()
  const start = ctx.currentTime
  // Two short downward chirps: "wuh-woof".
  for (const [offset, from, to] of [
    [0, 420, 180],
    [0.18, 380, 140]
  ] as const) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(from, start + offset)
    osc.frequency.exponentialRampToValueAtTime(to, start + offset + 0.14)
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.35), start + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.15)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start + offset)
    osc.stop(start + offset + 0.16)
  }
}

/** Play one bark at volume 0–1. */
export function playBark(volume: number): void {
  if (volume <= 0) return
  if (barkUrl) {
    const audio = new Audio(barkUrl)
    audio.volume = Math.min(1, volume)
    void audio.play().catch(() => beepWoof(volume))
  } else {
    beepWoof(volume)
  }
}
