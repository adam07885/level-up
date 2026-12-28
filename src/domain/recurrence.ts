import { addDays, dateRange, diffDays, startOfWeek, weekdayOf, type ISODate } from '../shared/dates'
import type { CalendarEvent, Dataset, Holiday } from '../shared/schema'

export type Occurrence = {
  /** Stable identity of one occurrence: `${eventId}@${date}`. */
  key: string
  date: ISODate
  event: CalendarEvent
}

export const isSchoolKind = (event: Pick<CalendarEvent, 'kind'>) => event.kind === 'course' || event.kind === 'school'

export const isHoliday = (holidays: Holiday[], date: ISODate) => holidays.some((h) => date >= h.start && date <= h.end)

export function occursOn(event: CalendarEvent, date: ISODate): boolean {
  const rule = event.recurrence
  if (!rule) return event.date === date
  if (date < event.date || (rule.until && date > rule.until)) return false
  if (!rule.weekdays.includes(weekdayOf(date)) || event.exdates.includes(date)) return false
  const weeks = diffDays(startOfWeek(event.date), startOfWeek(date)) / 7
  return weeks % rule.intervalWeeks === 0
}

export function expandEvents(data: Pick<Dataset, 'events' | 'holidays'>, from: ISODate, to: ISODate): Occurrence[] {
  const result: Occurrence[] = []
  const days = dateRange(from, to)
  for (const event of data.events) {
    const candidates = event.recurrence
      ? days
      : event.date >= from && event.date <= to ? [event.date] : []
    for (const date of candidates) {
      if (!occursOn(event, date)) continue
      // Detached single lessons follow the holiday rule only when they come from a series.
      if (isSchoolKind(event) && event.recurrence && isHoliday(data.holidays, date)) continue
      result.push({ key: `${event.id}@${date}`, date, event })
    }
  }
  return result.sort((a, b) => (a.date + a.event.start).localeCompare(b.date + b.event.start))
}

/** "Only this one": the series skips the date and a standalone copy takes its place. */
export function editOccurrence(
  series: CalendarEvent,
  occurrenceDate: ISODate,
  patch: Partial<CalendarEvent>,
  newId: string,
  stamp: string,
): [CalendarEvent, CalendarEvent] {
  const updatedSeries = deleteOccurrence(series, occurrenceDate, stamp)
  const single: CalendarEvent = {
    ...series,
    date: occurrenceDate,
    ...patch,
    id: newId,
    recurrence: null,
    exdates: [],
    seriesId: series.id,
    originalDate: occurrenceDate,
    manuallyEdited: true,
    createdAt: stamp,
    updatedAt: stamp,
  }
  return [updatedSeries, single]
}

export function deleteOccurrence(series: CalendarEvent, date: ISODate, stamp: string): CalendarEvent {
  return { ...series, exdates: [...new Set([...series.exdates, date])].sort(), updatedAt: stamp }
}

/** First date on or after `from` that falls on one of the weekdays. */
export function nextDateForWeekdays(from: ISODate, weekdays: number[]): ISODate {
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i)
    if (weekdays.includes(weekdayOf(date))) return date
  }
  return from
}
