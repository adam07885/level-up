import { Check } from 'lucide-react'
import { useRef, type DragEvent } from 'react'
import type { CalendarEntry } from '../../../domain/calendarEntries'
import { minToTime, type ISODate } from '../../../shared/dates'
import { capitalize } from '../../../i18n/format'
import { useStore } from '../../state/store'
import { entryTitle, GeneratedIcon, KIND_ICONS, kindClass, kindLabel } from '../labels'
import { canMove, useEntryActions } from './useEntryActions'

const HOUR_PX = 56
const SNAP_MIN = 15

const timeRange = (entry: CalendarEntry) =>
  entry.start === null ? '' : entry.end === null ? minToTime(entry.start) : `${minToTime(entry.start)} – ${minToTime(entry.end)}`

function useEntryLabel() {
  const { t, data } = useStore()
  return (entry: CalendarEntry) => {
    const lesson = entry.type === 'commute' ? undefined : entry.item?.event
    const subject = data.subjects.find((s) => s.id === lesson?.subjectId)
    const room = lesson?.room ?? ''
    const title = entryTitle(t, data, entry)
    const kind = kindLabel(t, entry.type)
    const generated = entry.item?.event.origin === 'generator' && entry.type !== 'commute'
    const skipped = entry.item?.event.sessionStatus === 'skipped'
    const parts = [kind === title ? title : `${kind} : ${title}`, timeRange(entry), subject && subject.name !== title ? subject.name : '', room, generated ? t.planning.generated : '',
      entry.done ? t.common.done : '', skipped ? t.events.statusSkipped : '']
    const struck = skipped || (entry.done && entry.type === 'deadline')
    return { title, generated, skipped, struck, subject, room, description: parts.filter(Boolean).join(', ') }
  }
}

export function EntryChip({ entry, showTime = true }: { entry: CalendarEntry; showTime?: boolean }) {
  const label = useEntryLabel()(entry)
  const { open } = useEntryActions()
  const Icon = KIND_ICONS[entry.type]
  return (
    <button type="button" className={`chip-entry ${kindClass(entry.type)}${label.struck ? ' is-struck' : ''}`} onClick={() => open(entry)} aria-label={label.description} title={label.description}>
      <Icon aria-hidden="true" size={12} />
      {showTime && entry.start !== null && <span className="chip-time">{minToTime(entry.start)}</span>}
      <span className="chip-title">{label.title}</span>
      {entry.done && <Check aria-hidden="true" size={12} />}
    </button>
  )
}

/** Places overlapping blocks side by side. */
function layoutDay(entries: CalendarEntry[]) {
  const sorted = [...entries].sort((a, b) => a.start! - b.start! || b.end! - a.end!)
  const placed: { entry: CalendarEntry; lane: number; lanes: number }[] = []
  let cluster: typeof placed = []
  let laneEnds: number[] = []
  let clusterEnd = -1
  const flush = () => {
    for (const item of cluster) item.lanes = laneEnds.length
    placed.push(...cluster)
    cluster = []
    laneEnds = []
  }
  for (const entry of sorted) {
    const end = entry.end ?? entry.start! + 30
    if (entry.start! >= clusterEnd) flush()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= entry.start!)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = end
    clusterEnd = Math.max(clusterEnd, end)
    cluster.push({ entry, lane, lanes: 1 })
  }
  flush()
  return placed
}

export function TimeGrid({ dates, entries, onDayClick }: { dates: ISODate[]; entries: CalendarEntry[]; onDayClick?(date: ISODate): void }) {
  const { fmt, today, now, t } = useStore()
  const label = useEntryLabel()
  const { open, move } = useEntryActions()
  const drag = useRef<{ entry: CalendarEntry; offset: number } | null>(null)

  const timed = entries.filter((e) => e.start !== null && dates.includes(e.date))
  const untimed = entries.filter((e) => e.start === null && dates.includes(e.date))
  const firstHour = Math.floor(Math.min(7 * 60, ...timed.map((e) => e.start!)) / 60)
  const lastHour = Math.ceil(Math.max(21 * 60, ...timed.map((e) => e.end ?? e.start! + 30)) / 60)
  const height = (lastHour - firstHour) * HOUR_PX
  const y = (minutes: number) => ((minutes - firstHour * 60) / 60) * HOUR_PX
  const nowMin = Number(now.slice(0, 2)) * 60 + Number(now.slice(3))

  const drop = (date: ISODate) => (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const current = drag.current
    drag.current = null
    if (!current) return
    const top = event.clientY - event.currentTarget.getBoundingClientRect().top - current.offset
    const minutes = Math.round((firstHour * 60 + (top / HOUR_PX) * 60) / SNAP_MIN) * SNAP_MIN
    void move(current.entry, date, minutes)
  }

  const lanesOf = (date: ISODate) => Math.max(1, ...layoutDay(timed.filter((e) => e.date === date)).map((x) => x.lanes))
  const columns = {
    gridTemplateColumns: `52px ${dates
      .map((date) => {
        const lanes = lanesOf(date)
        return `minmax(${Math.max(dates.length > 1 ? 84 : 200, lanes * 78)}px, ${lanes > 1 ? 1.5 : 1}fr)`
      })
      .join(' ')}`,
  }

  return (
    <div className="timegrid-scroll">
      <div className="timegrid">
        <div className="timegrid-row timegrid-head" style={columns}>
          <span />
          {dates.map((date) => {
            const text = <><span>{fmt.date(date, 'medium').split(' ')[0]}</span><strong>{Number(date.slice(8))}</strong></>
            return onDayClick ? (
              <button key={date} type="button" className={`timegrid-day${date === today ? ' is-today' : ''}`} aria-label={t.calendar.openDay(fmt.date(date, 'full'))} onClick={() => onDayClick(date)}>{text}</button>
            ) : (
              <div key={date} className={`timegrid-day${date === today ? ' is-today' : ''}`}>{text}</div>
            )
          })}
        </div>
        {untimed.length > 0 && (
          <div className="timegrid-row timegrid-untimed" style={columns}>
            <span className="timegrid-gutter-label">{t.calendar.allDay}</span>
            {dates.map((date) => (
              <div key={date}>{untimed.filter((e) => e.date === date).map((e) => <EntryChip key={e.key} entry={e} />)}</div>
            ))}
          </div>
        )}
        <div className="timegrid-row" style={columns}>
          <div className="timegrid-hours" style={{ height }} aria-hidden="true">
            {Array.from({ length: lastHour - firstHour }, (_, i) => <span key={i} style={{ top: i * HOUR_PX }}>{String(firstHour + i).padStart(2, '0')}:00</span>)}
          </div>
          {dates.map((date) => (
            <div
              key={date}
              className={`timegrid-col${date === today ? ' is-today' : ''}`}
              style={{ height, backgroundSize: `100% ${HOUR_PX}px` }}
              role="list"
              aria-label={capitalize(fmt.date(date, 'full'))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={drop(date)}
            >
              {layoutDay(timed.filter((e) => e.date === date)).map(({ entry, lane, lanes }) => {
                const info = label(entry)
                const Icon = KIND_ICONS[entry.type]
                const end = entry.end ?? entry.start! + 30
                const blockHeight = Math.max(20, y(end) - y(entry.start!) - 2)
                return (
                  <div key={entry.key} role="listitem">
                    <button
                      type="button"
                      className={['block', kindClass(entry.type), info.generated ? 'is-generated' : '', entry.done ? 'is-done' : '', info.skipped ? 'is-skipped' : '', blockHeight < 38 ? 'is-small' : ''].join(' ')}
                      style={{ top: y(entry.start!) + 1, height: blockHeight, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                      draggable={canMove(entry)}
                      onDragStart={(e) => {
                        drag.current = { entry, offset: e.clientY - e.currentTarget.getBoundingClientRect().top }
                        e.dataTransfer.setData('text/plain', entry.key)
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onClick={() => open(entry)}
                      aria-label={info.description}
                      title={info.description}
                    >
                      <span className="block-title">
                        <Icon aria-hidden="true" size={12} />
                        {info.generated && <GeneratedIcon aria-hidden="true" size={12} />}
                        {entry.done && <Check aria-hidden="true" size={12} />}
                        {info.subject && <i className="subject-dot" style={{ background: info.subject.color }} aria-hidden="true" />}
                        <span>{info.title}</span>
                      </span>
                      {blockHeight >= 38 && <span className="block-time">{timeRange(entry)}</span>}
                      {blockHeight >= 58 && info.room && <span className="block-time">{info.room}</span>}
                    </button>
                  </div>
                )
              })}
              {date === today && nowMin >= firstHour * 60 && nowMin <= lastHour * 60 && <div className="now-line" style={{ top: y(nowMin) }} aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AgendaList({ dates, entries, showEmptyDays }: { dates: ISODate[]; entries: CalendarEntry[]; showEmptyDays?: boolean }) {
  const { fmt, today, t } = useStore()
  const label = useEntryLabel()
  const { open } = useEntryActions()
  return (
    <div className="agenda">
      {dates.map((date) => {
        const list = entries.filter((e) => e.date === date)
        if (!list.length && !showEmptyDays) return null
        return (
          <section key={date} className="agenda-day">
            <h3 className={date === today ? 'is-today' : ''}>{capitalize(fmt.date(date, 'long'))}</h3>
            {list.length === 0 ? <p className="muted">{t.planning.nothingThisDay}</p> : (
              <ul className="plain-list">
                {list.map((entry) => {
                  const info = label(entry)
                  const Icon = KIND_ICONS[entry.type]
                  return (
                    <li key={entry.key}>
                      <button type="button" className={`agenda-item ${kindClass(entry.type)}${info.struck ? ' is-struck' : ''}`} onClick={() => open(entry)}>
                        <span className="agenda-time">{timeRange(entry) || t.calendar.allDay}</span>
                        <Icon aria-hidden="true" size={15} className="kind-icon" />
                        <span className="agenda-title">
                          {info.subject && <i className="subject-dot" style={{ background: info.subject.color }} aria-hidden="true" />}
                          {info.title}
                        </span>
                        <span className="muted">
                          {kindLabel(t, entry.type)}
                          {info.subject && info.subject.name !== info.title ? `, ${info.subject.name}` : ''}
                          {info.room ? `, ${info.room}` : ''}
                          {info.generated ? `, ${t.planning.generated.toLowerCase()}` : ''}
                          {entry.done ? `, ${t.common.done.toLowerCase()}` : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
