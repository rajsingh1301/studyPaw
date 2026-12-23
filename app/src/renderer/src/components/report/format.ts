export function minutes(ms: number): string {
  const m = Math.round(ms / 60_000)
  if (m < 1) return `${Math.round(ms / 1000)}s`
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export function sessionLabel(startedAt: number, studyMs: number, score: number): string {
  const d = new Date(startedAt)
  const today = new Date().toDateString() === d.toDateString()
  const day = today ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return `${day} ${time} · ${minutes(studyMs)} · focus ${score}`
}

export function weekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { weekday: 'short' })
}

/** Chart colours (validated with the dataviz palette checker; one per chart). */
export const COLORS = { distraction: '#c2372e', focus: '#127a70', sessions: '#1f2c5c', grid: '#dfe4ee', axis: '#59647f' }
