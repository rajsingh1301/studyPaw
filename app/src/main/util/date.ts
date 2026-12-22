// Local calendar dates (YYYY-MM-DD), shared by reports and rewards. Pure, no Electron.

/** Local calendar date YYYY-MM-DD. */
export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The local date `n` days after `date` (negative goes back). */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y!, m! - 1, d! + n).getTime())
}
