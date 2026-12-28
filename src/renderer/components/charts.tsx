/**
 * Small accessible charts drawn only from recorded values. One series per chart, one axis,
 * a plain-language legend, values on hover and keyboard focus, and a table view.
 */
import { useId, useState, type ReactNode } from 'react'
import { useStore } from '../state/store'
import { Button } from './ui'

export type BarPoint = {
  key: string
  /** Short label under the bar. */
  label: string
  /** Long label used by the tooltip and the table. */
  name: string
  value: number | null
  /** The period is not over yet: drawn hatched. */
  current?: boolean
}

export function niceMax(max: number): number {
  if (max <= 4) return 4
  const magnitude = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 5, 8, 10].map((m) => m * magnitude).find((candidate) => candidate >= max)!
}

function ChartFrame({ title, legend, empty, table, children }: { title: string; legend: ReactNode; empty: boolean; table: ReactNode; children: ReactNode }) {
  const { t } = useStore()
  const [showTable, setShowTable] = useState(false)
  const id = useId()
  return (
    <figure className="chart" aria-labelledby={id}>
      <figcaption>
        <h2 id={id}>{title}</h2>
        <p>{legend}</p>
      </figcaption>
      {empty ? <p className="chart-empty">{t.progress.emptyChart}</p> : showTable ? table : children}
      {!empty && <Button small variant="ghost" aria-pressed={showTable} onClick={() => setShowTable(!showTable)}>{showTable ? t.progress.hideTable : t.progress.showTable}</Button>}
    </figure>
  )
}

export function BarChart({ title, legend, points, format, yMax }: {
  title: string; legend: string; points: BarPoint[]; format(value: number): string; yMax?: number
}) {
  const { t } = useStore()
  const values = points.map((p) => p.value ?? 0)
  const highest = Math.max(0, ...values)
  const max = yMax ?? niceMax(highest)
  const empty = highest === 0
  const table = (
    <table>
      <thead><tr><th scope="col">{t.progress.week}</th><th scope="col">{t.progress.value}</th></tr></thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.key}>
            <th scope="row">{p.name}{p.current ? ` (${t.progress.current})` : ''}</th>
            <td>{p.value === null ? t.progress.noValue : format(p.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  return (
    <ChartFrame title={title} legend={legend} empty={empty} table={table}>
      <div className="bars">
        <div className="bars-axis" aria-hidden="true">
          <span>{format(max)}</span>
          <span>{format(max / 2)}</span>
          <span>{format(0)}</span>
        </div>
        <ul className="bars-plot">
          {points.map((p) => {
            const description = `${p.name}${p.current ? ` (${t.progress.current})` : ''} : ${p.value === null ? t.progress.noValue : format(p.value)}`
            // Only the current period and the highest one carry a permanent label.
            const labelled = p.value !== null && p.value > 0 && (p.current || p.value === highest)
            return (
              <li key={p.key} tabIndex={0} aria-label={description}>
                <span className="bar-track" aria-hidden="true">
                  <span className={`bar${p.current ? ' is-current' : ''}`} style={{ height: `${((p.value ?? 0) / max) * 100}%` }}>
                    {labelled && <span className="bar-value">{format(p.value!)}</span>}
                  </span>
                </span>
                <span className="bar-label" aria-hidden="true">{p.label}</span>
                <span className="bar-tip" aria-hidden="true">{description}</span>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="bars-key" aria-hidden="true"><i className="bar-swatch is-current" /> {t.progress.current}</p>
    </ChartFrame>
  )
}

export function HorizontalBars({ title, legend, rows }: { title: string; legend: string; rows: { key: string; label: string; value: number; display: string }[] }) {
  const { t } = useStore()
  const max = Math.max(0, ...rows.map((r) => r.value))
  const table = (
    <table>
      <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.label}</th><td>{r.display}</td></tr>)}</tbody>
      <caption className="sr-only">{t.progress.distribution}</caption>
    </table>
  )
  return (
    <ChartFrame title={title} legend={legend} empty={max === 0} table={table}>
      <ul className="hbars">
        {rows.filter((r) => r.value > 0).map((r) => (
          <li key={r.key}>
            <span>{r.label}</span>
            <span className="hbar-track" aria-hidden="true"><span style={{ width: `${(r.value / max) * 100}%` }} /></span>
            <span className="hbar-value">{r.display}</span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  )
}
