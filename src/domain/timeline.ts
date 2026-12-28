import { timeToMin, weekdayOf, type ISODate } from '../shared/dates'
import type { CalendarEvent, Dataset, EventKind } from '../shared/schema'
import { expandEvents, isSchoolKind, type Occurrence } from './recurrence'

export type TimelineType = EventKind | 'commute'

export type TimelineItem = {
  key: string
  type: TimelineType
  date: ISODate
  /** Minutes since midnight. Commutes may be clipped to the day. */
  start: number
  end: number
  title: string
  eventId: string
  event: CalendarEvent
}

export function sleepFor(data: Pick<Dataset, 'settings' | 'dayOverrides'>, date: ISODate): { wake: string; bed: string } {
  const usual = data.settings.week[String(weekdayOf(date)) as keyof Dataset['settings']['week']]
  const override = data.dayOverrides.find((o) => o.id === date)
  return { wake: override?.wake ?? usual.wake, bed: override?.bed ?? usual.bed }
}

/** Minutes since midnight when the user goes to bed; after-midnight bedtimes end the day at 24:00. */
export function awakeWindow(data: Pick<Dataset, 'settings' | 'dayOverrides'>, date: ISODate): { from: number; to: number } {
  const { wake, bed } = sleepFor(data, date)
  const from = timeToMin(wake)
  const to = timeToMin(bed)
  return { from, to: to > from ? to : 24 * 60 }
}

function commuteItem(occurrence: Occurrence, start: number, end: number, side: 'before' | 'after'): TimelineItem {
  return {
    key: `${occurrence.key}:commute-${side}`,
    type: 'commute',
    date: occurrence.date,
    start: Math.max(0, start),
    end: Math.min(24 * 60, end),
    title: '',
    eventId: occurrence.event.id,
    event: occurrence.event,
  }
}

export function itemsFromOccurrences(data: Dataset, date: ISODate, occurrences: Occurrence[]): TimelineItem[] {
  const today = occurrences.filter((o) => o.date === date)
  const items: TimelineItem[] = today.map((o) => ({
    key: o.key,
    type: o.event.kind,
    date,
    start: timeToMin(o.event.start),
    end: timeToMin(o.event.end),
    title: o.event.title,
    eventId: o.event.id,
    event: o.event,
  }))

  // The school commute wraps the whole school day: before the first lesson, after the last one.
  const school = today.filter((o) => isSchoolKind(o.event))
  if (school.length) {
    const setup = data.settings.week[String(weekdayOf(date)) as keyof Dataset['settings']['week']]
    const first = school.reduce((a, b) => (b.event.start < a.event.start ? b : a))
    const last = school.reduce((a, b) => (b.event.end > a.event.end ? b : a))
    const firstStart = timeToMin(first.event.start)
    const lastEnd = timeToMin(last.event.end)
    if (setup.commuteToMin) items.push(commuteItem(first, firstStart - setup.commuteToMin, firstStart, 'before'))
    if (setup.commuteFromMin) items.push(commuteItem(last, lastEnd, lastEnd + setup.commuteFromMin, 'after'))
  }

  for (const o of today) {
    if (isSchoolKind(o.event)) continue
    const start = timeToMin(o.event.start)
    const end = timeToMin(o.event.end)
    if (o.event.commuteBeforeMin) items.push(commuteItem(o, start - o.event.commuteBeforeMin, start, 'before'))
    if (o.event.commuteAfterMin) items.push(commuteItem(o, end, end + o.event.commuteAfterMin, 'after'))
  }

  return items.sort((a, b) => a.start - b.start || a.end - b.end)
}

export function dayItems(data: Dataset, date: ISODate): TimelineItem[] {
  return itemsFromOccurrences(data, date, expandEvents(data, date, date))
}
