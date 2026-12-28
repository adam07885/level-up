import { addDays, diffDays, startOfWeek, type ISODate } from '../shared/dates'
import type { CalendarEvent, Dataset } from '../shared/schema'
import type { ChangeSet } from './changes'
import { nextDateForWeekdays } from './recurrence'

type Context = { newId: () => string; stamp: string }

/**
 * Reuses a past week: copies its one-off entries. Repeating entries already cover the target
 * week, and sessions tied to a task belong to that task, so neither is copied.
 */
export function copyWeek(data: Dataset, sourceStart: ISODate, targetStart: ISODate, context: Context) {
  const sourceEnd = addDays(sourceStart, 6)
  const delta = diffDays(sourceStart, targetStart)
  const signature = (e: CalendarEvent) => [e.kind, e.title, e.date, e.start, e.end].join('|')
  const existing = new Set(data.events.map(signature))
  let duplicates = 0
  const events: CalendarEvent[] = []
  for (const source of data.events) {
    if (source.recurrence || source.seriesId || source.taskId) continue
    if (source.date < sourceStart || source.date > sourceEnd) continue
    const isSession = source.kind === 'study' || source.kind === 'workout'
    const copy: CalendarEvent = {
      ...source,
      id: context.newId(),
      date: addDays(source.date, delta),
      origin: 'manual',
      planId: null,
      manuallyEdited: false,
      sessionStatus: isSession ? 'planned' : null,
      createdAt: context.stamp,
      updatedAt: context.stamp,
    }
    if (existing.has(signature(copy))) duplicates++
    else events.push(copy)
  }
  return { events, duplicates }
}

const USUAL_DAY_KINDS = new Set(['course', 'school', 'break', 'meal'])

/** Copies the usual school day (lessons, breaks, sleep and commute) to other weekdays. */
export function duplicateUsualDay(data: Dataset, from: number, to: number[], context: Context): ChangeSet {
  const targets = to.filter((day) => day !== from)
  if (!targets.length) return {}
  const put: CalendarEvent[] = []
  const remove: string[] = []
  for (const series of data.events) {
    const rule = series.recurrence
    if (!rule || !USUAL_DAY_KINDS.has(series.kind)) continue
    if (rule.weekdays.includes(from)) {
      put.push({
        ...series,
        id: context.newId(),
        date: nextDateForWeekdays(startOfWeek(series.date), targets),
        recurrence: { ...rule, weekdays: [...targets].sort() },
        exdates: [],
        createdAt: context.stamp,
        updatedAt: context.stamp,
      })
    }
    if (rule.weekdays.some((day) => targets.includes(day))) {
      const weekdays = rule.weekdays.filter((day) => !targets.includes(day))
      if (weekdays.length) put.push({ ...series, recurrence: { ...rule, weekdays }, updatedAt: context.stamp })
      else remove.push(series.id)
    }
  }
  const week = { ...data.settings.week }
  for (const day of targets) week[String(day) as keyof typeof week] = { ...week[String(from) as keyof typeof week] }
  return { put: { events: put }, remove: { events: remove }, settings: { ...data.settings, week } }
}
