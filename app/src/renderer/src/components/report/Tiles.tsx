import type { ReactNode } from 'react'
import type { QuizScore } from '@shared/types'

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

/**
 * How well confidence matched results: "sure and wrong" answers are
 * misconceptions (they come back first), "guessed and right" is knowledge the
 * student didn't trust yet.
 */
export function ConfidenceTile({ quiz }: { quiz: QuizScore }) {
  if (!quiz.rated) return <Tile label="Confidence" value="—" sub="rate “how sure?” in the quiz" />
  const sure = quiz.confidentRight + quiz.confidentWrong
  return (
    <Tile
      label="Confidence"
      value={sure ? `${quiz.confidentRight}/${sure}` : '—'}
      sub={`sure & right · ${quiz.confidentWrong} sure & wrong · ${quiz.guessedRight} lucky guess${quiz.guessedRight === 1 ? '' : 'es'}`}
    />
  )
}
