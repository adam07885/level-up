/** Editing the usual week one weekday at a time. */
import { startOfWeek, type ISODate } from '../shared/dates'
import type { CalendarEvent, Dataset } from '../shared/schema'
import type { ChangeSet } from './changes'
import { nextDateForWeekdays } from './recurrence'

export type DayBlockKind = 'course' | 'school' | 'break' | 'meal'

export type DayBlock = {
  /** Null for a block that does not exist yet. */
  id: string | null
  kind: DayBlockKind
  title: string
  start: string
  end: string
  subjectId: string | null
  room: string
  /** 1 = every week, 2 = every other week (A/B weeks)… */
  intervalWeeks: number
}

const KINDS = new Set<string>(['course', 'school', 'break', 'meal'])

export function usualDaySeries(data: Dataset, weekday: number, today: ISODate): CalendarEvent[] {
  return data.events
    .filter((e) => KINDS.has(e.kind) && e.recurrence?.weekdays.includes(weekday) && (!e.recurrence.until || e.recurrence.until >= today))
    .sort((a, b) => a.start.localeCompare(b.start))
}

export function usualDayBlocks(data: Dataset, weekday: number, today: ISODate): DayBlock[] {
  return usualDaySeries(data, weekday, today).map((e) => ({
    id: e.id, kind: e.kind as DayBlockKind, title: e.title, start: e.start, end: e.end,
    subjectId: e.subjectId, room: e.room, intervalWeeks: e.recurrence!.intervalWeeks,
  }))
}

const sameBlock = (e: CalendarEvent, b: DayBlock) =>
  e.kind === b.kind && e.title === b.title && e.start === b.start && e.end === b.end &&
  e.subjectId === b.subjectId && e.room === b.room && e.recurrence!.intervalWeeks === b.intervalWeeks

/**
 * Replaces the blocks of one weekday. A series shared with other weekdays is split, so
 * the other days keep exactly what they had.
 */
export function setUsualDay(
  data: Dataset,
  weekday: number,
  blocks: DayBlock[],
  context: { newId: () => string; stamp: string; today: ISODate },
): ChangeSet {
  const put: CalendarEvent[] = []
  const remove: string[] = []
  const current = usualDaySeries(data, weekday, context.today)
  const detach = (series: CalendarEvent) => {
    const weekdays = series.recurrence!.weekdays.filter((d) => d !== weekday)
    if (weekdays.length) put.push({ ...series, recurrence: { ...series.recurrence!, weekdays }, updatedAt: context.stamp })
    else remove.push(series.id)
  }
  const fields = (b: DayBlock) => ({
    kind: b.kind, title: b.title, start: b.start, end: b.end, subjectId: b.subjectId, room: b.room,
  })

  for (const series of current) {
    if (!blocks.some((b) => b.id === series.id)) detach(series)
  }
  for (const block of blocks) {
    const series = current.find((e) => e.id === block.id)
    if (series && sameBlock(series, block)) continue
    if (series && series.recurrence!.weekdays.length === 1) {
      put.push({ ...series, ...fields(block), recurrence: { ...series.recurrence!, intervalWeeks: block.intervalWeeks }, updatedAt: context.stamp })
      continue
    }
    if (series) detach(series)
    const anchor = startOfWeek(series?.date ?? context.today)
    put.push({
      id: context.newId(),
      date: nextDateForWeekdays(anchor, [weekday]),
      ...fields(block),
      recurrence: { weekdays: [weekday], intervalWeeks: block.intervalWeeks, until: series?.recurrence!.until ?? null },
      exdates: [],
      notes: series?.notes ?? '',
      commuteBeforeMin: 0,
      commuteAfterMin: 0,
      isSport: false,
      origin: 'usual-week',
      seriesId: null,
      originalDate: null,
      taskId: null,
      workoutId: null,
      planId: null,
      manuallyEdited: false,
      sessionStatus: null,
      demo: false,
      createdAt: context.stamp,
      updatedAt: context.stamp,
    })
  }
  return { put: { events: put }, remove: { events: remove } }
}
