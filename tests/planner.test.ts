import { describe, expect, it } from 'vitest'
import { applyChanges } from '../src/domain/changes'
import { applyPlan, generatePlan, undoPlan, validateProposal, type PlanRequest, type ProposedSession } from '../src/domain/planner'
import { sleepFor, dayItems } from '../src/domain/timeline'
import { addDays, timeToMin, weekdayOf } from '../src/shared/dates'
import type { Dataset } from '../src/shared/schema'
import { dataset, event, task } from './helpers'

const monday = '2026-11-30'
const request: PlanRequest = { startDate: monday, today: '2026-11-29', now: '10:00', includeSport: true, mode: 'unplanned', variant: 0 }

function schoolWeek(): Dataset {
  const data = dataset({
    events: [
      event({ id: 'school', kind: 'school', date: monday, start: '08:00', end: '16:30', recurrence: { weekdays: [1, 2, 3, 4, 5], intervalWeeks: 1, until: null } }),
      event({ id: 'club', kind: 'activity', title: 'Club', date: '2026-12-02', start: '17:30', end: '19:00', commuteBeforeMin: 15, commuteAfterMin: 15 }),
    ],
  })
  for (const day of ['1', '2', '3', '4', '5'] as const) data.settings.week[day] = { wake: '06:45', bed: '22:00', commuteToMin: 30, commuteFromMin: 30 }
  return data
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd

function expectRespectsConstraints(data: Dataset, sessions: ProposedSession[]) {
  for (const s of sessions) {
    const start = timeToMin(s.start)
    const end = timeToMin(s.end)
    const sleep = sleepFor(data, s.date)
    expect(start).toBeGreaterThanOrEqual(timeToMin(sleep.wake) + data.settings.study.afterWakeMin)
    expect(end).toBeLessThanOrEqual(timeToMin(sleep.bed) - data.settings.study.beforeBedMin)
    for (const item of dayItems(data, s.date)) {
      expect(overlaps(start, end, item.start, item.end), `${s.title} ${s.date} ${s.start} over ${item.type}`).toBe(false)
    }
    for (const other of sessions) {
      if (other === s || other.date !== s.date) continue
      expect(overlaps(start, end, timeToMin(other.start), timeToMin(other.end))).toBe(false)
    }
  }
}

describe('generator: hard constraints', () => {
  it('never plans during sleep, lessons, commutes, meals or fixed activities', () => {
    const data = schoolWeek()
    data.tasks = Array.from({ length: 8 }, (_, i) => task({ title: `T${i}`, estimatedMin: 60, dueDate: addDays(monday, 2 + (i % 5)) }))
    const plan = generatePlan(data, request)
    expect(plan.sessions.length).toBeGreaterThan(5)
    expectRespectsConstraints(data, plan.sessions)
    for (const s of plan.sessions) {
      for (const meal of data.settings.study.mealWindows) {
        expect(overlaps(timeToMin(s.start), timeToMin(s.end), timeToMin(meal.start), timeToMin(meal.end))).toBe(false)
      }
    }
  })

  it('does not plan before school and leaves a rest period after school', () => {
    const data = schoolWeek()
    data.tasks = [task({ estimatedMin: 60, dueDate: '2026-12-02' })]
    for (const s of generatePlan(data, request).sessions.filter((x) => weekdayOf(x.date) <= 5)) {
      expect(timeToMin(s.start)).toBeGreaterThanOrEqual(timeToMin('17:00') + 30)
    }
  })

  it('never plans in the past on the current day', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 30, dueDate: '2026-11-29' })] })
    const plan = generatePlan(data, { ...request, startDate: '2026-11-29', now: '15:10', includeSport: false })
    expect(plan.sessions).toHaveLength(1)
    expect(plan.sessions[0]!.date).toBe('2026-11-29')
    expect(timeToMin(plan.sessions[0]!.start)).toBeGreaterThanOrEqual(timeToMin('15:10'))
  })
})

describe('generator: tasks', () => {
  it('finishes homework before its due date, splitting long work into sessions', () => {
    const data = schoolWeek()
    data.tasks = [task({ id: 'long', title: 'Exposé', estimatedMin: 120, dueDate: '2026-12-04' })]
    const sessions = generatePlan(data, request).sessions.filter((s) => s.taskId === 'long')
    expect(sessions.length).toBeGreaterThanOrEqual(3)
    expect(sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(120)
    for (const s of sessions) {
      expect(s.date < '2026-12-04').toBe(true)
      expect(s.minutes).toBeLessThanOrEqual(45)
    }
  })

  it('keeps an unsplittable task in one block', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 75, splittable: false, dueDate: '2026-12-05' })] })
    const sessions = generatePlan(data, request).sessions.filter((s) => s.type === 'study')
    expect(sessions.map((s) => s.minutes)).toEqual([75])
  })

  it('serves the nearest deadline first, and priority breaks ties', () => {
    const data = dataset({
      tasks: [
        task({ id: 'later', estimatedMin: 30, dueDate: '2026-12-06', priority: 'high' }),
        task({ id: 'low', estimatedMin: 30, dueDate: '2026-12-02', priority: 'low' }),
        task({ id: 'high', estimatedMin: 30, dueDate: '2026-12-02', priority: 'high' }),
      ],
    })
    data.settings.study.maxFreeDayMin = 30
    const order = generatePlan(data, { ...request, includeSport: false }).sessions
      .slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map((s) => s.taskId)
    expect(order).toEqual(['high', 'low', 'later'])
  })

  it('ignores finished and cancelled tasks and subtracts time already spent or planned', () => {
    const data = dataset({
      tasks: [
        task({ id: 'done', status: 'done', estimatedMin: 60 }),
        task({ id: 'cancelled', status: 'cancelled', estimatedMin: 60 }),
        task({ id: 'partial', estimatedMin: 90, dueDate: '2026-12-05' }),
      ],
      studyLogs: [{ id: 'l', date: '2026-11-28', minutes: 30, taskId: 'partial', subjectId: null, eventId: null, demo: false, createdAt: '2026-11-28T10:00:00.000Z' }],
      events: [event({ kind: 'study', taskId: 'partial', sessionStatus: 'planned', date: '2026-12-01', start: '17:00', end: '17:30' })],
    })
    const sessions = generatePlan(data, { ...request, includeSport: false }).sessions
    expect(new Set(sessions.map((s) => s.taskId))).toEqual(new Set(['partial']))
    expect(sessions.reduce((sum, s) => sum + s.minutes, 0)).toBe(30)
  })

  it('only schedules a share of work that is due far beyond the week', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 600, dueDate: '2026-12-27' })] })
    const total = generatePlan(data, { ...request, includeSport: false }).sessions.reduce((sum, s) => sum + s.minutes, 0)
    expect(total).toBeGreaterThanOrEqual(120)
    expect(total).toBeLessThanOrEqual(180)
  })
})

describe('generator: rest and overload', () => {
  it('respects the daily study limits and keeps free time', () => {
    const data = schoolWeek()
    data.tasks = Array.from({ length: 20 }, () => task({ estimatedMin: 90, dueDate: addDays(monday, 6) }))
    const plan = generatePlan(data, request)
    const perDay = new Map<string, number>()
    for (const s of plan.sessions.filter((x) => x.type === 'study')) perDay.set(s.date, (perDay.get(s.date) ?? 0) + s.minutes)
    for (const [date, minutes] of perDay) {
      const schoolDay = weekdayOf(date) <= 5
      expect(minutes).toBeLessThanOrEqual(schoolDay ? 90 : 150)
    }
    for (const day of plan.days) {
      expect(day.plannedMin).toBeLessThanOrEqual(Math.floor(day.freeMin * (1 - data.settings.study.freeReservePct / 100)))
    }
  })

  it('says clearly which work does not fit, instead of squeezing it in', () => {
    const data = schoolWeek()
    data.tasks = [task({ id: 'huge', estimatedMin: 900, dueDate: '2026-12-02' })]
    const plan = generatePlan(data, request)
    expect(plan.overloaded).toBe(true)
    expect(plan.unplaced[0]).toMatchObject({ taskId: 'huge', reason: 'no_slot_before_deadline' })
    expect(plan.unplaced[0]!.minutes).toBeGreaterThan(600)
    expect(plan.sessions.filter((s) => s.type === 'study').every((s) => s.date < '2026-12-02')).toBe(true)
  })

  it('leaves days marked without study empty', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 240, dueDate: '2026-12-07' })], dayOverrides: [{ id: '2026-12-02', wake: null, bed: null, noStudy: true, demo: false }] })
    data.settings.study.noStudyDays = [1]
    const dates = generatePlan(data, { ...request, includeSport: false }).sessions.map((s) => s.date)
    expect(dates).not.toContain(monday)
    expect(dates).not.toContain('2026-12-02')
  })
})

describe('generator: sport and recovery', () => {
  it('uses only available days, respects the frequency and leaves a rest day between sessions', () => {
    const data = dataset()
    data.settings.sport = { ...data.settings.sport, availableDays: [1, 2, 3, 4, 5, 6, 7], sessionsPerWeek: 3 }
    const days = generatePlan(data, request).sessions.filter((s) => s.type === 'workout').map((s) => s.date).sort()
    expect(days).toHaveLength(3)
    for (let i = 1; i < days.length; i++) expect(addDays(days[i - 1]!, 1) < days[i]!).toBe(true)
  })

  it('does not add a workout on the day of a sport activity and counts recent journal entries', () => {
    const data = dataset({
      events: [event({ kind: 'activity', isSport: true, date: '2026-12-01', start: '17:00', end: '18:30' })],
      workoutLogs: [{ id: 'w', date: '2026-11-29', workoutId: null, name: 'X', items: [], effort: null, energy: null, mood: null, notes: '', status: 'completed', durationMin: 20, eventId: null, demo: false, createdAt: '2026-11-29T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z' }],
    })
    data.settings.sport = { ...data.settings.sport, availableDays: [1, 2, 4], sessionsPerWeek: 3 }
    const days = generatePlan(data, request).sessions.filter((s) => s.type === 'workout').map((s) => s.date)
    expect(days).not.toContain('2026-12-01')
    expect(days).not.toContain(monday)
    expect(days).toContain('2026-12-03')
  })

  it('plans no workout when sport is switched off', () => {
    expect(generatePlan(dataset(), { ...request, includeSport: false }).sessions).toHaveLength(0)
  })

  it('keeps workouts well before bedtime', () => {
    const data = dataset()
    for (const s of generatePlan(data, request).sessions.filter((x) => x.type === 'workout')) {
      expect(timeToMin(s.end)).toBeLessThanOrEqual(timeToMin(sleepFor(data, s.date).bed) - 120)
    }
  })
})

describe('generator: existing plans and manual changes', () => {
  const generated = (patch = {}) =>
    event({ id: 'gen', kind: 'study', origin: 'generator', sessionStatus: 'planned', taskId: 'a', date: '2026-12-01', start: '18:00', end: '18:30', title: 'A', ...patch })

  it('keeps already planned sessions by default and never lists them as removed', () => {
    const data = dataset({ tasks: [task({ id: 'a', estimatedMin: 30, dueDate: '2026-12-04' })], events: [generated()] })
    const plan = generatePlan(data, { ...request, includeSport: false })
    expect(plan.sessions).toHaveLength(0)
    expect(plan.removed).toHaveLength(0)
  })

  it('in replace mode, only replaces untouched generated sessions and labels the differences', () => {
    const data = dataset({
      tasks: [task({ id: 'a', estimatedMin: 60, dueDate: '2026-12-04' }), task({ id: 'b', estimatedMin: 30, dueDate: '2026-12-04' })],
      events: [generated(), generated({ id: 'edited', date: '2026-12-02', manuallyEdited: true })],
    })
    const plan = generatePlan(data, { ...request, includeSport: false, mode: 'replace' })
    expect(plan.replaceable.map((e) => e.id)).toEqual(['gen'])
    expect(plan.sessions.filter((s) => s.taskId === 'a').reduce((n, s) => n + s.minutes, 0)).toBe(30)
    expect(plan.sessions.find((s) => s.taskId === 'b')!.change).toBe('new')
    expect(['unchanged', 'moved']).toContain(plan.sessions.find((s) => s.taskId === 'a')!.change)
  })

  it('produces the same proposal for the same input and an alternative on request', () => {
    const data = schoolWeek()
    data.tasks = [task({ estimatedMin: 90, dueDate: '2026-12-05' })]
    const slots = (variant: number) => generatePlan(data, { ...request, variant }).sessions.map((s) => `${s.date} ${s.start}`)
    expect(slots(0)).toEqual(slots(0))
    expect(slots(1)).not.toEqual(slots(0))
    expectRespectsConstraints(data, generatePlan(data, { ...request, variant: 1 }).sessions)
    expectRespectsConstraints(data, generatePlan(data, { ...request, variant: 2 }).sessions)
  })

  it('keeps the sessions the user pinned when regenerating', () => {
    const data = dataset({ tasks: [task({ id: 'a', estimatedMin: 60, dueDate: '2026-12-05' })] })
    const pinned: ProposedSession = { key: 'mine', type: 'study', title: 'Task', taskId: 'a', workoutId: null, date: '2026-12-03', start: '14:00', end: '14:30', minutes: 30, change: 'new', pinned: true }
    const plan = generatePlan(data, { ...request, includeSport: false, variant: 1, pinned: [pinned] })
    expect(plan.sessions).toContainEqual(pinned)
    expect(plan.sessions.reduce((n, s) => n + s.minutes, 0)).toBe(60)
  })

  it('rejects a manual edit that lands on a fixed commitment', () => {
    const data = schoolWeek()
    const bad: ProposedSession = { key: 'x', type: 'study', title: 'X', taskId: null, workoutId: null, date: monday, start: '10:00', end: '10:30', minutes: 30, change: 'new', pinned: true }
    expect(validateProposal(data, [bad])).toEqual([{ key: 'x', problem: 'overlap' }])
    expect(validateProposal(data, [{ ...bad, start: '23:00', end: '23:30' }])).toEqual([{ key: 'x', problem: 'sleep' }])
    expect(validateProposal(data, [{ ...bad, start: '18:00', end: '18:30' }])).toEqual([])
  })
})

describe('generator: apply and undo', () => {
  it('applies a proposal as marked sessions and restores the exact previous state on undo', () => {
    const data = dataset({
      tasks: [task({ id: 'a', estimatedMin: 60, dueDate: '2026-12-04' })],
      events: [event({ id: 'old', kind: 'study', origin: 'generator', sessionStatus: 'planned', taskId: 'a', date: '2026-12-01', start: '18:00', end: '18:30' })],
    })
    const proposal = generatePlan(data, { ...request, includeSport: false, mode: 'replace' })
    let n = 0
    const applied = applyChanges(data, applyPlan(data, proposal, { planId: 'p1', stamp: '2026-11-29T10:00:00.000Z', today: '2026-11-29', newId: () => `n${++n}` }))
    const added = applied.events.filter((e) => e.planId === 'p1')
    expect(added.length).toBeGreaterThan(0)
    expect(added.every((e) => e.origin === 'generator' && e.sessionStatus === 'planned')).toBe(true)
    expect(applied.events.some((e) => e.id === 'old')).toBe(false)
    expect(applied.plans).toHaveLength(1)

    const restored = applyChanges(applied, undoPlan(applied, 'p1'))
    expect(restored.events).toEqual(data.events)
    expect(restored.plans[0]!.undone).toBe(true)
  })
})

describe('generator: work that belongs to another week', () => {
  const study = (data: Dataset, patch: Partial<PlanRequest> = {}) => generatePlan(data, { ...request, includeSport: false, ...patch })

  it('leaves a task alone when its chosen day is after the period', () => {
    const data = dataset({ tasks: [task({ id: 'later', estimatedMin: 30, splittable: false, preferredDate: '2026-12-15', dueDate: '2026-12-20' })] })
    const plan = study(data)
    expect(plan.sessions).toEqual([])
    expect(plan.unplaced).toEqual([])
  })

  it('never shortens a task that must be done in one block', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 60, splittable: false, dueDate: '2026-12-27' })] })
    expect(study(data).sessions.map((s) => s.minutes)).toEqual([60])
  })

  it('does not report work that was due before the chosen period', () => {
    const data = dataset({ tasks: [task({ estimatedMin: 30, dueDate: '2026-12-02' })] })
    const plan = study(data, { startDate: '2026-12-07' })
    expect(plan.sessions).toEqual([])
    expect(plan.unplaced).toEqual([])
  })
})
