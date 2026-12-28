/** Everything the calendar and the lists show for a period, in one shape. */
import { dateRange, timeToMin, type ISODate } from '../shared/dates'
import type { Dataset } from '../shared/schema'
import { habitState } from './habits'
import { expandEvents, isSchoolKind } from './recurrence'
import { itemsFromOccurrences, type TimelineItem, type TimelineType } from './timeline'

export const CALENDAR_FILTERS = ['school', 'commute', 'activity', 'study', 'workout', 'deadline', 'exam', 'habit', 'pause'] as const
export type CalendarFilter = (typeof CALENDAR_FILTERS)[number]

export type EntryRef =
  | { kind: 'event'; id: string; date: ISODate }
  | { kind: 'task' | 'exam' | 'habit' | 'log'; id: string; date: ISODate }

export type CalendarEntry = {
  key: string
  date: ISODate
  filter: CalendarFilter
  type: TimelineType | 'deadline' | 'exam' | 'habit' | 'journal'
  /** Null for entries that have no precise time. */
  start: number | null
  end: number | null
  title: string
  done: boolean
  ref: EntryRef
  item?: TimelineItem
}

export function filterOf(item: TimelineItem): CalendarFilter {
  if (item.type === 'commute') return 'commute'
  if (isSchoolKind(item.event)) return 'school'
  if (item.type === 'break' || item.type === 'meal') return 'pause'
  if (item.type === 'study' || item.type === 'workout') return item.type
  return 'activity'
}

export function calendarEntries(data: Dataset, from: ISODate, to: ISODate, filters: Set<CalendarFilter>): CalendarEntry[] {
  const entries: CalendarEntry[] = []
  const add = (entry: CalendarEntry) => {
    if (filters.has(entry.filter)) entries.push(entry)
  }
  const occurrences = expandEvents(data, from, to)

  for (const date of dateRange(from, to)) {
    for (const item of itemsFromOccurrences(data, date, occurrences)) {
      add({
        key: item.key, date, filter: filterOf(item), type: item.type, start: item.start, end: item.end,
        title: item.title, done: item.event.sessionStatus === 'done', ref: { kind: 'event', id: item.eventId, date }, item,
      })
    }
    for (const habit of data.habits.filter((h) => h.showInCalendar)) {
      const state = habitState(habit, date, data.habitLogs)
      // A flexible weekly habit has no planned day: only what was actually recorded appears.
      const planned = habit.active && habit.frequency !== 'weekly' && state !== 'not_scheduled'
      if (!planned && state !== 'done') continue
      add({
        key: `habit:${habit.id}@${date}`, date, filter: 'habit', type: 'habit', start: null, end: null,
        title: habit.title, done: state === 'done', ref: { kind: 'habit', id: habit.id, date },
      })
    }
  }

  const inRange = (date: ISODate | null): date is ISODate => date !== null && date >= from && date <= to
  for (const task of data.tasks) {
    if (task.status === 'cancelled' || !inRange(task.dueDate)) continue
    add({
      key: `task:${task.id}`, date: task.dueDate, filter: 'deadline', type: 'deadline',
      start: task.dueTime ? timeToMin(task.dueTime) : null, end: null,
      title: task.title, done: task.status === 'done', ref: { kind: 'task', id: task.id, date: task.dueDate },
    })
  }
  for (const exam of data.exams) {
    if (!inRange(exam.date)) continue
    add({
      key: `exam:${exam.id}`, date: exam.date, filter: 'exam', type: 'exam',
      start: exam.time ? timeToMin(exam.time) : null, end: null,
      title: exam.title, done: false, ref: { kind: 'exam', id: exam.id, date: exam.date },
    })
  }
  for (const log of data.workoutLogs) {
    if (!inRange(log.date)) continue
    add({
      key: `log:${log.id}`, date: log.date, filter: 'workout', type: 'journal', start: null, end: null,
      title: log.name, done: true, ref: { kind: 'log', id: log.id, date: log.date },
    })
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title))
}
