import { useState } from 'react'
import { computeXp } from '../../../domain/levels'
import { DISTRIBUTION_KEYS, plannedDistribution, weeklySeries, type WeekFigures } from '../../../domain/progress'
import { addDays, startOfWeek } from '../../../shared/dates'
import { BarChart, HorizontalBars, type BarPoint } from '../../components/charts'
import { PageHeader, Panel, ProgressBar, Segmented } from '../../components/ui'
import { useStore } from '../../state/store'

const percent = (week: WeekFigures) => (week.habitExpected ? Math.round((week.habitDone / week.habitExpected) * 100) : null)

function Levels() {
  const { data, t } = useStore()
  const xp = computeXp(data)
  return (
    <Panel title={t.progress.levelTitle(xp.level)} className="level-panel">
      <ProgressBar value={xp.into} max={xp.needed} label={t.progress.toNext(xp.needed - xp.into)} />
      <p>{t.progress.points(xp.total)} — {t.progress.toNext(xp.needed - xp.into)}.</p>
      <p className="muted">{t.progress.levelNote}</p>
      <details>
        <summary>{t.progress.rulesTitle}</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{t.progress.ruleColumn}</th><th scope="col">{t.progress.unitColumn}</th><th scope="col">{t.progress.limitColumn}</th>
              <th scope="col">{t.progress.countColumn}</th><th scope="col">{t.progress.totalColumn}</th>
            </tr>
          </thead>
          <tbody>
            {xp.rules.map((rule) => (
              <tr key={rule.id}>
                <th scope="row">{t.progress.ruleNames[rule.id]}</th><td>{rule.perUnit}</td><td>{t.progress.ruleLimits[rule.id]}</td><td>{rule.count}</td><td>{rule.xp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Panel>
  )
}

export function ProgressPage() {
  const { data, t, fmt, today } = useStore()
  const [length, setLength] = useState<'4' | '8' | '12'>('8')
  const thisWeek = startOfWeek(today, data.settings.weekStartsOn)
  const starts = Array.from({ length: Number(length) }, (_, i) => addDays(thisWeek, -7 * (Number(length) - 1 - i)))
  const series = weeklySeries(data, starts, today)
  const current = series[series.length - 1]!
  const previous = series[series.length - 2]!

  const points = (value: (w: WeekFigures) => number | null): BarPoint[] =>
    series.map((w) => ({
      key: w.weekStart, label: fmt.date(w.weekStart, 'short'), name: t.progress.weekOf(fmt.date(w.weekStart, 'long')),
      value: value(w), current: w.weekStart === thisWeek,
    }))

  const compare = (now: number, before: number, show: (n: number) => string) =>
    now === 0 && before === 0 ? t.progress.noComparison : now === before ? t.progress.same
      : now > before ? t.progress.moreThan(show(now - before)) : t.progress.lessThan(show(before - now))

  const habitNow = percent(current)
  const habitBefore = percent(previous)
  const tiles = [
    { label: t.progress.tasks, value: String(current.tasksDone), note: compare(current.tasksDone, previous.tasksDone, String) },
    { label: t.progress.study, value: fmt.duration(current.studyMin), note: compare(current.studyMin, previous.studyMin, fmt.duration) },
    { label: t.progress.workouts, value: String(current.workouts), note: compare(current.workouts, previous.workouts, String) },
    {
      label: t.progress.habits, value: habitNow === null ? '—' : `${habitNow} %`,
      note: habitNow === null || habitBefore === null ? t.progress.noComparison : compare(habitNow, habitBefore, (n) => `${n} %`),
    },
  ]

  // Time axes end on a whole number of hours so the ticks stay readable.
  const studyAxis = Math.max(1, Math.ceil(Math.max(...series.map((w) => w.studyMin)) / 60)) * 60
  const distribution = plannedDistribution(data, thisWeek, addDays(thisWeek, 6))

  return (
    <>
      <PageHeader title={t.progress.title} subtitle={t.progress.subtitle} />
      {data.settings.levelsEnabled ? <Levels /> : <p className="muted">{t.progress.levelsOff}</p>}

      <h2 className="section-title">{t.progress.thisWeek}</h2>
      <dl className="stat-tiles">
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt>{tile.label}</dt>
            <dd className="stat-value">{tile.value}</dd>
            <dd className="muted">{tile.note}</dd>
          </div>
        ))}
      </dl>
      <p className="field-hint">{t.progress.partialNote}</p>

      <div className="toolbar">
        <Segmented legend={t.progress.period} value={length} onChange={setLength} options={(['4', '8', '12'] as const).map((value) => ({ value, label: t.progress.weeks(Number(value)) }))} />
      </div>
      <div className="chart-grid">
        <BarChart title={t.progress.tasks} legend={t.progress.tasksLegend} points={points((w) => w.tasksDone)} format={(n) => fmt.number(n)} />
        <BarChart title={t.progress.study} legend={t.progress.studyLegend} points={points((w) => w.studyMin)} yMax={studyAxis} format={(n) => fmt.duration(n)} />
        <BarChart title={t.progress.workouts} legend={t.progress.workoutsLegend} points={points((w) => w.workouts)} format={(n) => fmt.number(n)} />
        <BarChart title={t.progress.habits} legend={t.progress.habitsLegend} points={points(percent)} yMax={100} format={(n) => `${fmt.number(n)} %`} />
        <BarChart title={t.progress.effort} legend={t.progress.effortLegend} points={points((w) => w.effortAvg)} yMax={5} format={(n) => fmt.number(n, 1)} />
        <HorizontalBars title={t.progress.distribution} legend={t.progress.distributionLegend}
          rows={DISTRIBUTION_KEYS.map((key) => ({ key, label: t.progress.distributionKeys[key], value: distribution[key], display: fmt.duration(distribution[key]) })).sort((a, b) => b.value - a.value)} />
      </div>
      <p className="muted">{t.progress.notMedical}</p>
    </>
  )
}
