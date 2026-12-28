import { describe, expect, it } from 'vitest'
import { calendarEntries, CALENDAR_FILTERS } from '../src/domain/calendarEntries'
import { dataset, event, habit, task } from './helpers'

const day = '2026-11-30'
const stamp = '2026-11-30T10:00:00.000Z'
const data = () =>
  dataset({
    events: [event({ id: 'school', kind: 'school', title: '', date: day, start: '08:00', end: '16:00' })],
    tasks: [task({ id: 'due', dueDate: day, dueTime: '18:00' }), task({ id: 'done', dueDate: day, status: 'done' }), task({ id: 'gone', dueDate: day, status: 'cancelled' })],
    exams: [{ id: 'exam', title: 'Histoire', subjectId: null, date: day, time: null, notes: '', topics: [], demo: false, createdAt: stamp, updatedAt: stamp }],
    habits: [habit({ id: 'daily' }), habit({ id: 'weekly', frequency: 'weekly' }), habit({ id: 'hidden', showInCalendar: false }), habit({ id: 'paused', active: false })],
    workoutLogs: [{ id: 'log', date: day, workoutId: null, name: 'Libre', items: [], effort: null, energy: null, mood: null, notes: '', status: 'completed', durationMin: null, eventId: null, demo: false, createdAt: stamp, updatedAt: stamp }],
  })

describe('calendar entries', () => {
  it('gathers lessons, due dates, tests, scheduled habits and logged workouts', () => {
    const entries = calendarEntries(data(), day, day, new Set(CALENDAR_FILTERS))
    expect(entries.map((e) => `${e.type}:${e.ref.id}`).sort()).toEqual(
      ['deadline:done', 'deadline:due', 'exam:exam', 'habit:daily', 'journal:log', 'school:school'].sort(),
    )
    expect(entries.find((e) => e.ref.id === 'done')!.done).toBe(true)
    expect(entries.find((e) => e.ref.id === 'due')!.start).toBe(18 * 60)
  })

  it('respects the filters and lists untimed entries first', () => {
    expect(calendarEntries(data(), day, day, new Set(['school'])).map((e) => e.type)).toEqual(['school'])
    const starts = calendarEntries(data(), day, day, new Set(CALENDAR_FILTERS)).map((e) => e.start ?? -1)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
  })
})
