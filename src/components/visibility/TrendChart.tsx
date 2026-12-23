'use client'

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export type TrendPoint = {
  at: number
  date: string
  /** Null when the check had too little data to score. */
  score: number | null
  change: number | null
  newBaseline: boolean
  segment: number
}

const LINE = 'var(--color-primary)'
const INK = 'var(--color-text-secondary)'
const GRID = 'var(--color-border)'

type TipProps = { active?: boolean; payload?: readonly { payload?: unknown }[] }

function Tip({ active, payload }: TipProps) {
  const p = payload?.[0]?.payload as TrendPoint | undefined
  if (!active || !p) return null
  return (
    <div className="rounded-md border border-border bg-white px-3 py-2 text-xs shadow-sm">
      <p className="text-text-secondary">{p.date}</p>
      <p className="mt-0.5 text-sm font-semibold text-dark">{p.score === null ? 'Not enough data' : `Score ${p.score.toFixed(1)}`}</p>
      {p.change !== null && (
        <p className="text-text-secondary">
          {p.change > 0 ? '+' : ''}
          {p.change.toFixed(1)} from the check before
        </p>
      )}
      {p.newBaseline && <p className="text-text-secondary">New baseline</p>}
    </div>
  )
}

/** Score over time, oldest first. Each baseline is its own line, so two that can't be compared are never joined. */
export function TrendChart({ points, label }: { points: TrendPoint[]; label: string }) {
  const segments = [...new Set(points.map((p) => p.segment))]
  const data = points.map((p) => ({ ...p, ...Object.fromEntries(segments.map((s) => [`s${s}`, p.segment === s ? p.score : null])) }))
  const dates = new Map(points.map((p) => [p.at, p.date.replace(/, \d{4}$/, '')]))
  return (
    <div className="h-64 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 20, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="at"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            ticks={points.map((p) => p.at)}
            tickFormatter={(at: number) => dates.get(at) ?? ''}
            minTickGap={24}
            padding={{ left: 16, right: 16 }}
            tick={{ fontSize: 12, fill: INK }}
            tickLine={false}
            axisLine={{ stroke: GRID }}
          />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 12, fill: INK }} tickLine={false} axisLine={false} />
          <Tooltip content={(props) => <Tip active={props.active} payload={props.payload} />} cursor={{ stroke: INK, strokeWidth: 1 }} />
          {points
            .filter((p) => p.newBaseline)
            .map((p) => (
              <ReferenceLine
                key={p.at}
                x={p.at}
                stroke={INK}
                strokeDasharray="3 3"
                label={{ value: 'New baseline', position: 'top', fontSize: 11, fill: INK }}
              />
            ))}
          {segments.map((s) => (
            <Line
              key={s}
              dataKey={`s${s}`}
              type="linear"
              stroke={LINE}
              strokeWidth={2}
              dot={{ r: 4, fill: LINE, stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: LINE, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
