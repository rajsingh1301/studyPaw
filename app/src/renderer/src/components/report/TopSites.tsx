import type { SiteStat } from '@shared/types'
import { COLORS, minutes } from './format'

/** Ranked list with thin magnitude bars. */
export function TopSites({ sites }: { sites: SiteStat[] }) {
  if (sites.length === 0) return <p className="muted">No distractions. 🐾</p>
  const max = Math.max(...sites.map((s) => s.ms), 1)
  return (
    <ol className="rp-sites">
      {sites.map((s) => (
        <li key={s.site} title={`${s.site}: ${s.count} time${s.count === 1 ? '' : 's'}, ${minutes(s.ms)}`}>
          <div className="rp-site-row">
            <span className="rp-site-name">{s.site}</span>
            <span className="rp-site-num">
              {minutes(s.ms)} · {s.count}×
            </span>
          </div>
          <div className="rp-site-track">
            <div className="rp-site-bar" style={{ width: `${(100 * s.ms) / max}%`, background: COLORS.distraction }} />
          </div>
        </li>
      ))}
    </ol>
  )
}
