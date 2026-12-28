import { emptyDataset } from '../src/domain/defaults'
import type { CalendarEvent, Dataset, Habit, Task } from '../src/shared/schema'
import { zEvent, zHabit, zTask } from '../src/shared/schema'

const STAMP = '2026-11-01T10:00:00.000Z'
let counter = 0
const nextId = () => `t${++counter}`

export function dataset(patch: Partial<Dataset> = {}): Dataset {
  return { ...emptyDataset('fr'), ...patch }
}

export function event(patch: Partial<CalendarEvent> & Pick<CalendarEvent, 'date' | 'start' | 'end'>): CalendarEvent {
  return zEvent.parse({ id: nextId(), kind: 'event', title: 'Event', createdAt: STAMP, updatedAt: STAMP, ...patch })
}

export function task(patch: Partial<Task> = {}): Task {
  return zTask.parse({ id: nextId(), title: 'Task', category: 'homework', createdAt: STAMP, updatedAt: STAMP, ...patch })
}

export function habit(patch: Partial<Habit> = {}): Habit {
  return zHabit.parse({
    id: nextId(),
    title: 'Habit',
    frequency: 'daily',
    startDate: '2026-11-01',
    createdAt: STAMP,
    updatedAt: STAMP,
    ...patch,
  })
}
