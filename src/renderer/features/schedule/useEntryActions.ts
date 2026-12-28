import type { CalendarEntry } from '../../../domain/calendarEntries'
import type { ChangeSet } from '../../../domain/changes'
import { editOccurrence, isSchoolKind, nextDateForWeekdays } from '../../../domain/recurrence'
import { minToTime, startOfWeek, weekdayOf, type ISODate } from '../../../shared/dates'
import type { CalendarEvent } from '../../../shared/schema'
import { useStore } from '../../state/store'
import { useClashWarning } from '../useClashWarning'

export const canMove = (entry: CalendarEntry) => entry.ref.kind === 'event' && entry.type !== 'commute'

/** Opening and moving anything shown in a schedule or a calendar. */
export function useEntryActions() {
  const { data, t, openEditor, navigate, toast, ask, commit, newId, stamp } = useStore()
  const warn = useClashWarning()

  const open = (entry: CalendarEntry) => {
    const { ref } = entry
    if (entry.type === 'commute' && entry.item && isSchoolKind(entry.item.event)) {
      toast({ message: t.events.schoolCommute, action: { label: t.common.open, run: () => navigate('school') } })
      return
    }
    if (ref.kind === 'event') openEditor({ type: 'event', id: ref.id, occurrenceDate: ref.date })
    else if (ref.kind === 'task') openEditor({ type: 'task', id: ref.id })
    else if (ref.kind === 'exam') openEditor({ type: 'exam', id: ref.id })
    else if (ref.kind === 'habit') openEditor({ type: 'habit', id: ref.id })
    else openEditor({ type: 'workoutLog', id: ref.id })
  }

  const move = async (entry: CalendarEntry, date: ISODate, startMin: number) => {
    const event = data.events.find((e) => e.id === entry.ref.id)
    if (!event || !canMove(entry)) return
    const length = entry.end! - entry.start!
    const from = Math.max(0, Math.min(24 * 60 - 1 - length, startMin))
    const times = { start: minToTime(from), end: minToTime(from + length) }
    if (date === entry.date && times.start === event.start) return

    let changes: ChangeSet
    let checkId = event.id
    if (event.recurrence) {
      const scope = await ask({
        title: t.events.moved,
        body: t.events.scope,
        actions: [
          { id: 'all', label: t.events.scopeAll, variant: 'secondary' },
          { id: 'one', label: t.events.scopeOne, variant: 'primary' },
        ],
      })
      if (!scope) return
      if (scope === 'one') {
        const [series, single] = editOccurrence(event, entry.date, { ...times, date }, newId(), stamp())
        changes = { put: { events: [series, single] } }
        checkId = single.id
      } else {
        const weekdays = [...new Set(event.recurrence.weekdays.map((d) => (d === weekdayOf(entry.date) ? weekdayOf(date) : d)))].sort()
        const moved: CalendarEvent = {
          ...event, ...times, date: nextDateForWeekdays(startOfWeek(event.date), weekdays),
          recurrence: { ...event.recurrence, weekdays }, updatedAt: stamp(),
        }
        changes = { put: { events: [moved] } }
      }
    } else {
      changes = { put: { events: [{ ...event, ...times, date, manuallyEdited: true, updatedAt: stamp() }] } }
    }
    if (!(await warn(changes, [checkId], t.events.moveAnyway))) return
    await commit(changes, { message: t.events.moved, undo: true })
  }

  return { open, move }
}
