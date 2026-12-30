import { useId } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dateRange, formatValue, recordDate, shortDate } from '../utils/format'
import { Disclosure, Table } from './ui'
import { Empty } from './shared'
import type { ReactNode } from 'react'

export interface TrendPoint {
  date: string
  value: number | null
}

export default function TrendChart({
  title,
  unit,
  points,
  from,
  to,
  emptyAction,
  target,
  connectNulls = false,
}: {
  title: string
  unit: string
  points: TrendPoint[]
  from?: string
  to?: string
  emptyAction?: ReactNode
  target?: number
  connectNulls?: boolean
}) {
  const id = useId()
  const recorded = points.filter((point) => point.value != null)
  const recent = recorded.at(-1)
  const range = from && to ? dateRange(from, to) : 'All dates'
  return (
    <figure aria-labelledby={`${id}-label`} className="trend-figure">
      <figcaption id={`${id}-label`} className="chart-caption">
        <span>
          {title} <span className="muted">({unit})</span>
        </span>
        <span className="muted">{range}</span>
      </figcaption>
      {recent ? (
        <>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={points}
                title={`${title} in ${unit}, ${range}`}
                margin={{ top: 8, right: 14, left: 0, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={shortDate}
                  tick={{ fill: 'var(--muted)', fontSize: 'var(--fs-label)' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                  tickMargin={8}
                />
                <YAxis
                  width={47}
                  tickFormatter={(value) => formatValue(Number(value))}
                  domain={target == null && unit === 'kg' ? ['auto', 'auto'] : [0, 'auto']}
                  tick={{ fill: 'var(--muted)', fontSize: 'var(--fs-label)' }}
                  axisLine={false}
                  tickLine={false}
                  tickMargin={5}
                />
                <Tooltip
                  isAnimationActive={false}
                  labelFormatter={(value) => (typeof value === 'string' ? recordDate(value) : '')}
                  formatter={(value) => [formatValue(Number(value), unit), title]}
                  cursor={{ stroke: 'var(--control-line)' }}
                  contentStyle={{
                    background: 'var(--surface-raised)',
                    border: '1px solid var(--control-line)',
                    borderRadius: 'var(--control-radius)',
                  }}
                  labelStyle={{ color: 'var(--ink)' }}
                  itemStyle={{ color: 'var(--muted)' }}
                />
                {target != null && (
                  <ReferenceLine y={target} stroke="var(--muted)" strokeDasharray="4 4" ifOverflow="extendDomain" />
                )}
                <Line
                  type="linear"
                  dataKey="value"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  connectNulls={connectNulls}
                  isAnimationActive={false}
                  dot={{ r: 3, fill: 'var(--surface)', strokeWidth: 2 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="muted small chart-summary">
            {recorded.length} {recorded.length === 1 ? 'entry' : 'entries'} · Latest {formatValue(recent.value, unit)}{' '}
            on {shortDate(recent.date)}
            {target != null ? ` · Daily target ${formatValue(target, unit)}` : ''}
          </p>
          <Disclosure label="View chart data">
            <Table label={`${title} chart data`}>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">
                    {title} ({unit})
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.date}>
                    <td>{recordDate(point.date)}</td>
                    <td>{formatValue(point.value)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Disclosure>
        </>
      ) : (
        <Empty message={`No ${title.toLowerCase()} records in this range.`} action={emptyAction} />
      )}
    </figure>
  )
}
