import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SessionSummary } from '@shared/types'
import { COLORS } from './format'

interface Point {
  min: number
  distracted: number
  title?: string
}

/** When during the session the user was distracted (step chart), with "for study" presses marked. */
export function DistractionTimeline({ summary }: { summary: SessionSummary }) {
  const span = Math.max(0.1, (summary.endedAt - summary.startedAt) / 60_000)
  // ~5 evenly spaced ticks on a "nice" step (in minutes).
  const step = [1 / 12, 1 / 6, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60].find((st) => span / st <= 5) ?? 120
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step)
  const clock = (min: number) => `${Math.floor(min)}:${String(Math.round((min % 1) * 60)).padStart(2, '0')}`
  const tickLabel = (min: number) => (step < 1 ? clock(min) : `${min}m`)
  const at = (ms: number) => Math.min(span, Math.max(0, (ms - summary.startedAt) / 60_000))
  const counted = summary.distractions.filter((d) => !d.overridden).sort((a, b) => a.startedAt - b.startedAt)
  const overridden = summary.distractions.filter((d) => d.overridden)

  const points: Point[] = [{ min: 0, distracted: 0 }]
  for (const d of counted) {
    const start = at(d.startedAt)
    const end = at(d.endedAt ?? summary.endedAt)
    points.push({ min: start, distracted: 0 }, { min: start, distracted: 1, title: d.window.title }, { min: end, distracted: 1, title: d.window.title }, { min: end, distracted: 0 })
  }
  points.push({ min: span, distracted: 0 })

  if (counted.length === 0 && overridden.length === 0) {
    return <p className="muted">No distractions this session — the whole bar would be focus.</p>
  }

  return (
    <div className="rp-chart" role="img" aria-label={`${counted.length} distractions over ${Math.round(span)} minutes`}>
      <ResponsiveContainer width="100%" height={150}>
        <AreaChart data={points} margin={{ top: 18, right: 18, bottom: 0, left: 16 }}>
          <XAxis
            dataKey="min"
            type="number"
            domain={[0, span]}
            ticks={ticks}
            interval={0}
            tickFormatter={tickLabel}
            tick={{ fill: COLORS.axis, fontSize: 12 }}
            stroke={COLORS.grid}
          />
          <YAxis hide domain={[0, 1.15]} />
          <Tooltip
            cursor={{ stroke: COLORS.axis, strokeDasharray: '3 3' }}
            content={({ active, label }) => {
              if (!active || typeof label !== 'number') return null
              const hit = counted.find((d) => at(d.startedAt) <= label && label <= at(d.endedAt ?? summary.endedAt))
              return (
                <div className="rp-tooltip">
                  <strong>{clock(label)}</strong>{' '}
                  {hit ? `distracted — ${hit.window.title}` : 'focused'}
                </div>
              )
            }}
          />
          {overridden.map((d) => (
            <ReferenceLine
              key={d.id}
              x={at(d.startedAt)}
              stroke={COLORS.focus}
              strokeDasharray="4 3"
              label={{ value: 'for study', position: 'top', fill: COLORS.axis, fontSize: 11 }}
            />
          ))}
          <Area
            type="stepAfter"
            dataKey="distracted"
            stroke={COLORS.distraction}
            strokeWidth={2}
            fill={COLORS.distraction}
            fillOpacity={0.25}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <div className="rp-chart-note muted">
        Raised = distracted. {overridden.length > 0 && 'Dashed lines = marked “for study”.'}
      </div>
    </div>
  )
}
