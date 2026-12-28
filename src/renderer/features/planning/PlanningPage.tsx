import { CalendarPlus, ChevronLeft, ChevronRight, Copy, SlidersHorizontal, TriangleAlert, Undo2, WandSparkles } from 'lucide-react'
import { useState } from 'react'
import { calendarEntries, type CalendarFilter } from '../../../domain/calendarEntries'
import { findConflicts } from '../../../domain/conflicts'
import { addDays, dateRange, startOfWeek } from '../../../shared/dates'
import { capitalize } from '../../../i18n/format'
import { DateField, INVALID } from '../../components/fields'
import { Badge, Button, EmptyState, IconButton, PageHeader, Segmented } from '../../components/ui'
import { useStore } from '../../state/store'
import { eventTitle, itemTitle } from '../labels'
import { AgendaList, TimeGrid } from '../schedule/ScheduleViews'
import { useUndoPlan } from './useUndoPlan'

const FILTERS = new Set<CalendarFilter>(['school', 'commute', 'activity', 'study', 'workout', 'deadline', 'exam', 'pause'])

export function PlanningPage() {
  const { data, t, fmt, today, openEditor } = useStore()
  const undo = useUndoPlan()
  const [view, setView] = useState<'week' | 'day' | 'list'>('week')
  const [start, setStart] = useState(() => startOfWeek(today, data.settings.weekStartsOn))
  const [day, setDay] = useState(today)
  const [showChanges, setShowChanges] = useState(false)

  const dates = view === 'day' ? [day] : dateRange(start, addDays(start, 6))
  const entries = calendarEntries(data, dates[0]!, dates[dates.length - 1]!, FILTERS)
  const conflicts = findConflicts(data, dates[0]!, dates[dates.length - 1]!)
  const lastPlan = [...data.plans].filter((p) => !p.undone).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt))[0]
  const added = lastPlan ? data.events.filter((e) => lastPlan.addedIds.includes(e.id)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)) : []
  const override = data.dayOverrides.find((o) => o.id === day)

  const shift = (direction: number) => {
    if (view === 'day') setDay(addDays(day, direction))
    else setStart(addDays(start, 7 * direction))
  }
  const goToday = () => {
    setDay(today)
    setStart(startOfWeek(today, data.settings.weekStartsOn))
  }
  const openDay = (date: string) => {
    setDay(date)
    setView('day')
  }

  return (
    <>
      <PageHeader title={t.planning.title} subtitle={t.planning.subtitle} actions={
        <>
          <Button icon={Copy} onClick={() => openEditor({ type: 'weekTools', targetStart: start })}>{t.planning.weekTools}</Button>
          <Button icon={CalendarPlus} onClick={() => openEditor({ type: 'event', defaults: { date: view === 'day' ? day : start < today ? today : start } })}>{t.home.addEvent}</Button>
          <Button variant="primary" icon={WandSparkles} onClick={() => openEditor({ type: 'generator', startDate: view === 'day' ? day : start })}>{t.planning.generate}</Button>
        </>
      } />

      <div className="toolbar">
        <div className="toolbar-group">
          <IconButton icon={ChevronLeft} label={t.planning.previous} onClick={() => shift(-1)} />
          <Button small onClick={goToday}>{view === 'day' ? t.common.today : t.planning.thisWeek}</Button>
          <IconButton icon={ChevronRight} label={t.planning.next} onClick={() => shift(1)} />
        </div>
        <DateField
          className="compact"
          label={view === 'day' ? t.common.date : t.planning.startDate}
          value={view === 'day' ? day : start}
          onChange={(v) => {
            if (!v || v === INVALID) return
            if (view === 'day') setDay(v)
            else setStart(v)
          }}
        />
        <Segmented hideLegend legend={t.planning.viewLabel} value={view} onChange={setView} options={[{ value: 'week', label: t.planning.viewWeek }, { value: 'day', label: t.planning.viewDay }, { value: 'list', label: t.planning.viewList }]} />
      </div>

      {conflicts.length > 0 && (
        <details className="callout callout-warn">
          <summary><TriangleAlert aria-hidden="true" size={16} /> {t.planning.conflicts(conflicts.length)}</summary>
          <ul>
            {conflicts.slice(0, 20).map((c) => (
              <li key={c.id}>
                <button type="button" className="text-button" onClick={() => openEditor({ type: 'event', id: c.a.eventId, occurrenceDate: c.date })}>
                  {fmt.date(c.date, 'medium')} : {c.type === 'sleep' || !c.b ? t.planning.conflictSleep(itemTitle(t, data, c.a)) : t.planning.conflictOverlap(itemTitle(t, data, c.a), itemTitle(t, data, c.b))}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {lastPlan && (added.length > 0 || lastPlan.removed.length > 0) && (
        <section className="plan-banner" aria-label={t.planning.lastTitle}>
          <div>
            <strong>{t.planning.lastTitle}</strong> <span className="muted">{fmt.dateTime(lastPlan.appliedAt)}</span>
            <p>{t.planning.lastDetail(added.length, lastPlan.removed.length)}</p>
          </div>
          <Button small variant="ghost" aria-expanded={showChanges} onClick={() => setShowChanges(!showChanges)}>{showChanges ? t.planning.hideChanges : t.planning.showChanges}</Button>
          <Button small icon={Undo2} onClick={() => void undo(lastPlan.id)}>{t.planning.undoLast}</Button>
          {showChanges && (
            <ul className="plain-list rows plan-changes">
              {added.map((e) => <li key={e.id}><Badge tone="accent">{t.planning.changeAdded}</Badge><span>{capitalize(fmt.date(e.date, 'medium'))} {e.start} – {e.end}</span><span>{eventTitle(t, data, e)}</span></li>)}
              {lastPlan.removed.map((e) => <li key={`r-${e.id}`}><Badge>{t.planning.changeRemoved}</Badge><span>{capitalize(fmt.date(e.date, 'medium'))} {e.start} – {e.end}</span><span>{eventTitle(t, data, e)}</span></li>)}
            </ul>
          )}
        </section>
      )}

      {view === 'day' && (
        <div className="toolbar">
          <Button small icon={SlidersHorizontal} onClick={() => openEditor({ type: 'dayOverride', date: day })}>{t.planning.adjustDay}</Button>
          {override && <Badge tone="accent">{t.planning.adjusted}</Badge>}
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState icon={CalendarPlus} text={t.planning.empty}>
          <Button onClick={() => openEditor({ type: 'event', defaults: { date: dates[0] } })}>{t.home.addEvent}</Button>
        </EmptyState>
      ) : view === 'list' ? (
        <AgendaList dates={dates} entries={entries} showEmptyDays />
      ) : (
        <>
          <TimeGrid dates={dates} entries={entries} onDayClick={view === 'week' ? openDay : undefined} />
          <p className="field-hint">{t.planning.dragHint}</p>
        </>
      )}
    </>
  )
}
