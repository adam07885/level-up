import { addDays, dateRange, startOfWeek, weekdayOf, type ISODate } from '../shared/dates'
import type { Habit, HabitLog } from '../shared/schema'
import type { ChangeSet } from './changes'

export type HabitState = 'done' | 'skipped' | 'pending' | 'not_scheduled'

export const habitLogId = (habitId: string, date: ISODate) => `${habitId}_${date}`

export function setHabitStatus(habitId: string, date: ISODate, status: HabitLog['status'] | null, demo = false): ChangeSet {
  const id = habitLogId(habitId, date)
  return status === null
    ? { remove: { habitLogs: [id] } }
    : { put: { habitLogs: [{ id, habitId, date, status, demo }] } }
}

export function isScheduled(habit: Habit, date: ISODate): boolean {
  if (date < habit.startDate) return false
  return habit.frequency !== 'days' || habit.days.includes(weekdayOf(date))
}

export function doneInRange(habit: Habit, logs: HabitLog[], from: ISODate, to: ISODate): number {
  return logs.filter((l) => l.habitId === habit.id && l.status === 'done' && l.date >= from && l.date <= to).length
}

export function habitState(habit: Habit, date: ISODate, logs: HabitLog[]): HabitState {
  const id = habitLogId(habit.id, date)
  const log = logs.find((l) => l.id === id)
  if (log) return log.status
  if (!isScheduled(habit, date)) return 'not_scheduled'
  if (habit.frequency === 'weekly') {
    const monday = startOfWeek(date)
    if (doneInRange(habit, logs, monday, addDays(monday, 6)) >= habit.timesPerWeek) return 'not_scheduled'
  }
  return 'pending'
}

/** Skipped days are neutral: rest and holidays never count against the user. */
export function regularity(habit: Habit, logs: HabitLog[], from: ISODate, to: ISODate): { done: number; expected: number } {
  const start = from > habit.startDate ? from : habit.startDate
  if (start > to) return { done: 0, expected: 0 }
  const own = new Map(logs.filter((l) => l.habitId === habit.id).map((l) => [l.date, l.status]))
  const days = dateRange(start, to)
  if (habit.frequency !== 'weekly') {
    const scheduled = days.filter((d) => isScheduled(habit, d) && own.get(d) !== 'skipped')
    return { done: scheduled.filter((d) => own.get(d) === 'done').length, expected: scheduled.length }
  }
  const weeks = new Map<ISODate, ISODate[]>()
  for (const day of days) {
    const monday = startOfWeek(day)
    weeks.set(monday, [...(weeks.get(monday) ?? []), day])
  }
  let done = 0
  let expected = 0
  for (const list of weeks.values()) {
    const target = Math.min(habit.timesPerWeek, list.filter((d) => own.get(d) !== 'skipped').length)
    expected += target
    done += Math.min(target, list.filter((d) => own.get(d) === 'done').length)
  }
  return { done, expected }
}
