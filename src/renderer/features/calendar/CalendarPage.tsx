import { CalendarPlus, CalendarSearch, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { CALENDAR_FILTERS, calendarEntries, type CalendarFilter } from '../../../domain/calendarEntries'
import { addDays, addMonths, dateRange, monthGrid, startOfWeek } from '../../../shared/dates'
import { capitalize } from '../../../i18n/format'
import { Button, EmptyState, IconButton, PageHeader, Segmented } from '../../components/ui'
import { useStore } from '../../state/store'
import { KIND_ICONS, kindClass, type VisualKind } from '../labels'
import { AgendaList, EntryChip, TimeGrid } from '../schedule/ScheduleViews'

type View = 'month' | 'week' | 'day' | 'agenda'

const FILTER_KIND: Record<CalendarFilter, VisualKind> = {
  school: 'school', commute: 'commute', activity: 'activity', study: 'study', workout: 'workout', deadline: 'deadline', exam: 'exam', habit: 'habit', pause: 'break',
}

const MAX_PER_CELL = 3

export function CalendarPage() {
  const { data, t, fmt, today, openEditor } = useStore()
  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(today)
  // The month view starts without the most frequent items so it stays readable.
  const [filters, setFilters] = useState<Set<CalendarFilter>>(() => new Set(['school', 'activity', 'study', 'workout', 'deadline', 'exam']))

  const weekStart = startOfWeek(cursor, data.settings.weekStartsOn)
  const dates =
    view === 'month' ? monthGrid(cursor, data.settings.weekStartsOn)
      : view === 'week' ? dateRange(weekStart, addDays(weekStart, 6))
        : view === 'day' ? [cursor]
          : dateRange(cursor, addDays(cursor, 29))
  const entries = calendarEntries(data, dates[0]!, dates[dates.length - 1]!, filters)

  const shift = (direction: number) => {
    if (view === 'month') setCursor(addMonths(cursor, direction))
    else setCursor(addDays(cursor, direction * (view === 'week' ? 7 : view === 'day' ? 1 : 30)))
  }
  const openDay = (date: string) => {
    setCursor(date)
    setView('day')
  }
  const toggle = (filter: CalendarFilter) => {
    const next = new Set(filters)
    if (!next.delete(filter)) next.add(filter)
    setFilters(next)
  }

  const heading =
    view === 'month' ? fmt.date(cursor, 'monthYear')
      : view === 'day' ? fmt.date(cursor, 'full')
        : `${fmt.date(dates[0]!, 'short')} – ${fmt.date(dates[dates.length - 1]!, 'short')} ${dates[dates.length - 1]!.slice(0, 4)}`

  return (
    <>
      <PageHeader title={t.calendar.title} actions={<Button variant="primary" icon={CalendarPlus} onClick={() => openEditor({ type: 'event', defaults: { date: cursor } })}>{t.home.addEvent}</Button>} />
      <div className="toolbar">
        <div className="toolbar-group">
          <IconButton icon={ChevronLeft} label={t.calendar.previous} onClick={() => shift(-1)} />
          <Button small onClick={() => setCursor(today)}>{t.common.today}</Button>
          <IconButton icon={ChevronRight} label={t.calendar.next} onClick={() => shift(1)} />
        </div>
        <h2 className="period-title" aria-live="polite">{capitalize(heading)}</h2>
        <Segmented hideLegend legend={t.planning.viewLabel} value={view} onChange={setView} options={[
          { value: 'month', label: t.calendar.viewMonth }, { value: 'week', label: t.calendar.viewWeek }, { value: 'day', label: t.calendar.viewDay }, { value: 'agenda', label: t.calendar.viewAgenda },
        ]} />
      </div>
      <fieldset className="filter-chips">
        <legend className="sr-only">{t.calendar.filters}</legend>
        {CALENDAR_FILTERS.map((filter) => {
          const Icon = KIND_ICONS[FILTER_KIND[filter]]
          return (
            <label key={filter} className={`${kindClass(FILTER_KIND[filter])}${filters.has(filter) ? ' is-selected' : ''}`}>
              <input type="checkbox" checked={filters.has(filter)} onChange={() => toggle(filter)} />
              <Icon aria-hidden="true" size={13} />
              {t.calendar.filterNames[filter]}
            </label>
          )
        })}
      </fieldset>

      {view === 'month' && (
        <div className="month">
          <div className="month-row month-head" aria-hidden="true">
            {dates.slice(0, 7).map((date) => <div key={date}>{fmt.date(date, 'medium').split(' ')[0]}</div>)}
          </div>
          {Array.from({ length: 6 }, (_, week) => (
            <div key={week} className="month-row">
              {dates.slice(week * 7, week * 7 + 7).map((date) => {
                const list = entries.filter((e) => e.date === date)
                return (
                  <div key={date} className={`month-cell${date.slice(0, 7) !== cursor.slice(0, 7) ? ' outside' : ''}${date === today ? ' is-today' : ''}`}>
                    <button type="button" className="month-day" aria-label={t.calendar.openDay(fmt.date(date, 'full'))} onClick={() => openDay(date)}>{Number(date.slice(8))}</button>
                    {list.slice(0, MAX_PER_CELL).map((entry) => <EntryChip key={entry.key} entry={entry} showTime={false} />)}
                    {list.length > MAX_PER_CELL && <button type="button" className="month-more" onClick={() => openDay(date)}>{t.calendar.more(list.length - MAX_PER_CELL)}</button>}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {(view === 'week' || view === 'day') && <TimeGrid dates={dates} entries={entries} onDayClick={view === 'week' ? openDay : undefined} />}
      {view === 'agenda' && (entries.length ? <AgendaList dates={dates} entries={entries} /> : <EmptyState icon={CalendarSearch} text={t.calendar.agendaEmpty} />)}
    </>
  )
}
