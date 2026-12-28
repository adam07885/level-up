/**
 * The day as a running track, from wake-up to bedtime. What is planned sits on the lane;
 * what stays empty is free time, shown as such on purpose.
 */
import { calendarEntries, type CalendarEntry, type CalendarFilter } from '../../../domain/calendarEntries'
import { awakeWindow } from '../../../domain/timeline'
import { minToTime } from '../../../shared/dates'
import { useStore } from '../../state/store'
import { entryTitle, KIND_ICONS, kindClass, kindLabel } from '../labels'
import { useEntryActions } from '../schedule/useEntryActions'

const TRACK_FILTERS = new Set<CalendarFilter>(['school', 'commute', 'activity', 'study', 'workout', 'pause'])

export function DayTrack() {
  const { data, t, today, now } = useStore()
  const { open } = useEntryActions()
  const window = awakeWindow(data, today)
  const entries = calendarEntries(data, today, today, TRACK_FILTERS)
    .filter((e) => e.start !== null && e.end !== null && e.item?.event.sessionStatus !== 'skipped')
  const from = Math.min(window.from, ...entries.map((e) => e.start!))
  const to = Math.max(window.to, ...entries.map((e) => e.end!))
  const span = Math.max(60, to - from)
  const percent = (minutes: number) => `${((minutes - from) / span) * 100}%`
  const nowMin = Number(now.slice(0, 2)) * 60 + Number(now.slice(3))

  // Pauses inside school hours get their own thin lane so they stay clickable.
  const isInner = (e: CalendarEntry) => e.filter === 'pause' && entries.some((o) => o.filter === 'school' && e.start! >= o.start! && e.end! <= o.end!)
  const hours = Array.from({ length: 25 }, (_, h) => h * 60).filter((m) => m >= from && m <= to && (m / 60) % 2 === 0)
  const legend = [...new Map(entries.map((e) => [kindClass(e.type), e])).values()]

  return (
    <section className="track" aria-labelledby="track-title">
      <header>
        <h2 id="track-title">{t.home.track}</h2>
        <p>{entries.length ? t.home.trackHelp : t.home.trackEmpty}</p>
      </header>
      <div className="track-lane">
        {entries.map((entry) => {
          const title = entryTitle(t, data, entry)
          const description = `${kindLabel(t, entry.type)} : ${title}, ${minToTime(entry.start!)} – ${minToTime(entry.end!)}`
          const Icon = KIND_ICONS[entry.type]
          return (
            <button
              key={entry.key}
              type="button"
              className={`track-seg ${kindClass(entry.type)}${isInner(entry) ? ' is-inner' : ''}${entry.done ? ' is-done' : ''}`}
              style={{ left: percent(entry.start!), width: `${((entry.end! - entry.start!) / span) * 100}%` }}
              aria-label={description}
              title={description}
              onClick={() => open(entry)}
            >
              <Icon aria-hidden="true" size={14} />
              <span>{title}</span>
            </button>
          )
        })}
        {nowMin >= from && nowMin <= to && (
          <div className="track-now" style={{ left: percent(nowMin) }}>
            <span>{t.home.now} {now}</span>
          </div>
        )}
      </div>
      <div className="track-hours" aria-hidden="true">
        {hours.map((m) => <span key={m} className={m - from < span * 0.03 ? 'at-start' : to - m < span * 0.03 ? 'at-end' : ''} style={{ left: percent(m) }}>{minToTime(m)}</span>)}
      </div>
      {legend.length > 0 && (
        <ul className="track-legend">
          {legend.map((e) => {
            const Icon = KIND_ICONS[e.type]
            return <li key={kindClass(e.type)} className={kindClass(e.type)}><Icon aria-hidden="true" size={13} />{kindLabel(t, e.type)}</li>
          })}
        </ul>
      )}
    </section>
  )
}
