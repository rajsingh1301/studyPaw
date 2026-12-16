import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DayStat } from '@shared/types'
import { COLORS, weekday } from './format'

function DayBars({ days, dataKey, color, unit, label }: { days: DayStat[]; dataKey: 'focusMinutes' | 'sessions'; color: string; unit: string; label: string }) {
  const data = days.map((d) => ({ ...d, day: weekday(d.date) }))
  return (
    <div className="rp-chart" role="img" aria-label={`${label} per day for the last 7 days`}>
      <div className="rp-chart-title">{label}</div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid vertical={false} stroke={COLORS.grid} />
          <XAxis dataKey="day" tick={{ fill: COLORS.axis, fontSize: 12 }} stroke={COLORS.grid} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: COLORS.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: 'rgba(90, 62, 43, 0.06)' }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as (DayStat & { day: string }) | undefined
              if (!active || !p) return null
              return (
                <div className="rp-tooltip">
                  <strong>{p.day} {p.date.slice(5)}</strong> {p[dataKey]} {unit}
                </div>
              )
            }}
          />
          <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function WeeklyCharts({ days }: { days: DayStat[] }) {
  return (
    <>
      <div className="rp-two">
        <DayBars days={days} dataKey="focusMinutes" color={COLORS.focus} unit="focused minutes" label="Focused minutes" />
        <DayBars days={days} dataKey="sessions" color={COLORS.sessions} unit="sessions" label="Sessions" />
      </div>
      <details className="rp-table">
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Focused minutes</th>
              <th>Sessions</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>
                  {weekday(d.date)} {d.date.slice(5)}
                </td>
                <td>{d.focusMinutes}</td>
                <td>{d.sessions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
