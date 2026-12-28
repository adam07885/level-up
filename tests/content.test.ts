import { describe, expect, it } from 'vitest'
import { BUILTIN_EXERCISES, BUILTIN_WORKOUTS, exerciseView, workoutView } from '../src/content/exercises'
import { workoutRotation } from '../src/domain/planner'
import { setUsualDay } from '../src/domain/usualWeek'
import { applyChanges } from '../src/domain/changes'
import { dataset, event } from './helpers'

describe('built-in training content stays beginner friendly', () => {
  it('describes every exercise in both languages with an easier option and a modest range', () => {
    for (const exercise of BUILTIN_EXERCISES) {
      for (const language of ['fr', 'en'] as const) {
        const view = exerciseView(exercise, language)
        for (const text of [view.name, view.explanation, view.technique, view.easier, view.harder]) {
          expect(text.length, exercise.id).toBeGreaterThan(3)
        }
      }
      expect(exercise.min).toBeLessThanOrEqual(exercise.max)
      expect(exercise.max, exercise.id).toBeLessThanOrEqual(exercise.unit === 'reps' ? 15 : 90)
      expect(exercise.restSec).toBeGreaterThanOrEqual(20)
    }
  })

  it('keeps volumes low and only references known exercises', () => {
    const ids = new Set(BUILTIN_EXERCISES.map((e) => e.id))
    expect(BUILTIN_WORKOUTS).toHaveLength(5)
    for (const workout of BUILTIN_WORKOUTS) {
      expect(workout.durationMin).toBeLessThanOrEqual(30)
      expect(workout.items.length).toBeLessThanOrEqual(7)
      for (const item of workout.items) {
        expect(ids.has(item.exerciseId), item.exerciseId).toBe(true)
        expect(item.setsMax).toBeLessThanOrEqual(3)
        expect(item.setsMin).toBeLessThanOrEqual(item.setsMax)
        expect(item.amountMin).toBeLessThanOrEqual(item.amountMax)
      }
      expect(workoutView(workout, 'en').name).not.toBe('')
    }
  })

  it('has a template for every focus the planner can pick', () => {
    const ids = new Set(BUILTIN_WORKOUTS.map((w) => w.id))
    for (const focus of [...workoutRotation(true), ...workoutRotation(false)]) expect(ids.has(`builtin:${focus}`)).toBe(true)
  })
})

describe('editing the usual week', () => {
  let n = 0
  const context = { newId: () => `u${++n}`, stamp: '2026-11-29T10:00:00.000Z', today: '2026-11-29' }
  const base = () =>
    dataset({
      events: [event({ id: 'shared', kind: 'course', title: 'Maths', date: '2026-11-30', start: '08:00', end: '09:00', origin: 'usual-week', recurrence: { weekdays: [1, 3], intervalWeeks: 1, until: null } })],
    })
  const block = { id: 'shared', kind: 'course' as const, title: 'Maths', start: '08:00', end: '09:00', subjectId: null, room: '', intervalWeeks: 1 }

  it('changes one weekday without altering the other days of a shared lesson', () => {
    const data = base()
    const after = applyChanges(data, setUsualDay(data, 1, [{ ...block, start: '10:00', end: '11:00' }], context))
    expect(after.events.find((e) => e.id === 'shared')!.recurrence!.weekdays).toEqual([3])
    expect(after.events.find((e) => e.id === 'u1')).toMatchObject({ start: '10:00', date: '2026-11-30', recurrence: { weekdays: [1] }, origin: 'usual-week' })
  })

  it('does nothing when nothing changed, and adds or removes blocks', () => {
    const data = base()
    expect(applyChanges(data, setUsualDay(data, 1, [block], context)).events).toEqual(data.events)
    const added = applyChanges(data, setUsualDay(data, 2, [{ ...block, id: null, kind: 'school', title: '' }], context))
    expect(added.events).toHaveLength(2)
    // A new block starts in the current week (today is Sunday 29 November).
    expect(added.events[1]).toMatchObject({ kind: 'school', date: '2026-11-24', recurrence: { weekdays: [2] } })
    const removed = applyChanges(data, setUsualDay(data, 1, [], context))
    expect(removed.events[0]!.recurrence!.weekdays).toEqual([3])
  })
})
