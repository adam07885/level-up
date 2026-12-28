import { addDays, dateRange, type ISODate } from '../shared/dates'
import type { Dataset } from '../shared/schema'
import { regularity } from './habits'
import { expandEvents, isSchoolKind } from './recurrence'
import { itemsFromOccurrences } from './timeline'

export type WeekFigures = {
  weekStart: ISODate
  tasksDone: number
  studyMin: number
  workouts: number
  habitDone: number
  habitExpected: number
  /** Average perceived effort (1 to 5) of the journal entries that have one. */
  effortAvg: number | null
}

export function weeklySeries(data: Dataset, weekStarts: ISODate[], today: ISODate): WeekFigures[] {
  return weekStarts.map((weekStart) => {
    const end = addDays(weekStart, 6)
    const inWeek = (date: ISODate | null) => date !== null && date >= weekStart && date <= end
    const workouts = data.workoutLogs.filter((l) => inWeek(l.date))
    const efforts = workouts.flatMap((l) => (l.effort ? [l.effort] : []))
    const habits = data.habits
      .filter((h) => h.active)
      .map((h) => regularity(h, data.habitLogs, weekStart, end < today ? end : today))
    return {
      weekStart,
      tasksDone: data.tasks.filter((t) => t.status === 'done' && inWeek(t.completedDate)).length,
      studyMin: data.studyLogs.filter((l) => inWeek(l.date)).reduce((sum, l) => sum + l.minutes, 0),
      workouts: workouts.length,
      habitDone: habits.reduce((sum, h) => sum + h.done, 0),
      habitExpected: habits.reduce((sum, h) => sum + h.expected, 0),
      effortAvg: efforts.length ? efforts.reduce((a, b) => a + b, 0) / efforts.length : null,
    }
  })
}

export const DISTRIBUTION_KEYS = ['school', 'commute', 'activity', 'event', 'study', 'workout', 'pause'] as const
export type DistributionKey = (typeof DISTRIBUTION_KEYS)[number]

export function plannedDistribution(data: Dataset, from: ISODate, to: ISODate): Record<DistributionKey, number> {
  const totals = Object.fromEntries(DISTRIBUTION_KEYS.map((k) => [k, 0])) as Record<DistributionKey, number>
  const occurrences = expandEvents(data, from, to)
  for (const date of dateRange(from, to)) {
    for (const item of itemsFromOccurrences(data, date, occurrences)) {
      if (item.event.sessionStatus === 'skipped') continue
      const key: DistributionKey =
        item.type === 'commute' ? 'commute'
          : isSchoolKind(item.event) ? 'school'
            : item.type === 'break' || item.type === 'meal' ? 'pause'
              : (item.type as DistributionKey)
      totals[key] += item.end - item.start
    }
  }
  return totals
}

/** School work planned for one day, and the time actually recorded that day. */
export function studyForDay(data: Dataset, date: ISODate): { planned: number; done: number } {
  const planned = expandEvents(data, date, date)
    .filter((o) => o.event.kind === 'study' && o.event.sessionStatus !== 'skipped')
    .reduce((sum, o) => sum + minutesBetween(o.event.start, o.event.end), 0)
  const done = data.studyLogs.filter((l) => l.date === date).reduce((sum, l) => sum + l.minutes, 0)
  return { planned, done }
}

export function minutesBetween(start: string, end: string): number {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  return toMin(end) - toMin(start)
}
