import { addDays, dateRange, type ISODate } from '../shared/dates'
import type { Dataset } from '../shared/schema'
import { applyChanges, type ChangeSet } from './changes'
import { expandEvents, isSchoolKind, occursOn } from './recurrence'
import { awakeWindow, itemsFromOccurrences, type TimelineItem } from './timeline'

export type Conflict = { id: string; date: ISODate; type: 'overlap' | 'sleep'; a: TimelineItem; b: TimelineItem | null }

const isPause = (item: TimelineItem) => item.type === 'break' || item.type === 'meal'

function compatible(a: TimelineItem, b: TimelineItem): boolean {
  // Lunch or recess inside school hours is normal.
  if ((isPause(a) && isSchoolKind(b.event)) || (isPause(b) && isSchoolKind(a.event))) return true
  if (isPause(a) && isPause(b)) return true
  // An item never conflicts with its own travel time, and two commutes may merge.
  return a.eventId === b.eventId || (a.type === 'commute' && b.type === 'commute')
}

export function conflictsInDay(date: ISODate, items: TimelineItem[], window: { from: number; to: number }): Conflict[] {
  const active = items.filter((i) => i.event.sessionStatus !== 'skipped')
  const conflicts: Conflict[] = []
  for (let i = 0; i < active.length; i++) {
    const a = active[i]!
    if (a.type !== 'commute' && (a.start < window.from || a.end > window.to)) {
      conflicts.push({ id: `sleep:${a.key}`, date, type: 'sleep', a, b: null })
    }
    for (let j = i + 1; j < active.length; j++) {
      const b = active[j]!
      if (a.start < b.end && b.start < a.end && !compatible(a, b)) {
        conflicts.push({ id: `overlap:${a.key}:${b.key}`, date, type: 'overlap', a, b })
      }
    }
  }
  return conflicts
}

export function findConflicts(data: Dataset, from: ISODate, to: ISODate): Conflict[] {
  const occurrences = expandEvents(data, from, to)
  return dateRange(from, to).flatMap((date) =>
    conflictsInDay(date, itemsFromOccurrences(data, date, occurrences), awakeWindow(data, date)),
  )
}

export type Clash = { date: ISODate; type: 'overlap' | 'sleep'; other: TimelineItem | null }

/**
 * What the given entries would collide with once `changes` are applied. Repeating entries are
 * checked on their coming occurrences; one warning is kept per other entry.
 */
export function clashesFor(data: Dataset, changes: ChangeSet, eventIds: string[], today: ISODate): Clash[] {
  const after = applyChanges(data, changes)
  const clashes = new Map<string, Clash>()
  for (const event of after.events.filter((e) => eventIds.includes(e.id))) {
    const from = event.recurrence && today > event.date ? today : event.date
    const dates = event.recurrence ? dateRange(from, addDays(from, 55)).filter((d) => occursOn(event, d)) : [event.date]
    for (const date of dates) {
      for (const conflict of findConflicts(after, date, date)) {
        const mine = conflict.a.eventId === event.id
        if (!mine && conflict.b?.eventId !== event.id) continue
        const other = conflict.type === 'sleep' ? null : mine ? conflict.b : conflict.a
        const key = other ? other.eventId : 'sleep'
        if (!clashes.has(key)) clashes.set(key, { date, type: conflict.type, other })
      }
    }
  }
  return [...clashes.values()]
}
