import type { ReactNode } from 'react'

export function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rp-tile">
      <div className="rp-tile-label">{label}</div>
      <div className="rp-tile-value">{value}</div>
      {sub && <div className="rp-tile-sub">{sub}</div>}
    </div>
  )
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rp-panel">
      <h3>{title}</h3>
      {children}
    </section>
  )
}
