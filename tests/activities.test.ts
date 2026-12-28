import { describe, expect, it } from 'vitest'
import { applyChanges } from '../src/domain/changes'
import { buildDemoData, removeDemoData } from '../src/domain/demo'
import { proposeRevisions, revisionTasks } from '../src/domain/exams'
import { habitState, regularity, setHabitStatus } from '../src/domain/habits'
import { computeXp, levelFromXp } from '../src/domain/levels'
import { plannedDistribution, weeklySeries } from '../src/domain/progress'
import { dueReminders, isQuiet, remindersForDate } from '../src/domain/reminders'
import { cancelTask, completeTask, filterTasks, nextRepeatDate, postponeTask, reopenTask, sortTasks } from '../src/domain/tasks'
import { copyWeek, duplicateUsualDay } from '../src/domain/weekCopy'
import { COLLECTION_NAMES, zCollections, type Exam, type HabitLog } from '../src/shared/schema'
import { dataset, event, habit, task } from './helpers'

const ctx = { stamp: '2026-11-30T18:00:00.000Z', today: '2026-11-30' }
let n = 0
const newId = () => `id${++n}`

describe('tasks', () => {
  it('computes the next date of a repeating task', () => {
    expect(nextRepeatDate('2027-01-31', { freq: 'monthly', interval: 1 })).toBe('2027-02-28')
    expect(nextRepeatDate('2026-12-28', { freq: 'weekly', interval: 2 })).toBe('2027-01-11')
    expect(nextRepeatDate('2026-12-31', { freq: 'daily', interval: 1 })).toBe('2027-01-01')
  })

  it('completing a repeating task keeps its history and creates the next one exactly once', () => {
    const data = dataset({ tasks: [task({ id: 'bag', dueDate: '2026-11-30', repeat: { freq: 'weekly', interval: 1 }, subtasks: [{ id: 's', title: 'x', done: true }] })] })
    const once = applyChanges(data, completeTask(data, 'bag', ctx))
    expect(once.tasks.map((t) => [t.id, t.status, t.dueDate])).toEqual([['bag', 'done', '2026-11-30'], ['bag@2026-12-07', 'todo', '2026-12-07']])
    expect(once.tasks[0]).toMatchObject({ completedDate: '2026-11-30', history: [{ action: 'completed' }] })
    expect(once.tasks[1]!.subtasks[0]!.done).toBe(false)

    const reopened = applyChanges(once, reopenTask(once, 'bag', ctx))
    const again = applyChanges(reopened, completeTask(reopened, 'bag', ctx))
    expect(again.tasks).toHaveLength(2)
  })

  it('does not pile up past copies of a repeating task completed late', () => {
    const data = dataset({ tasks: [task({ id: 'r', dueDate: '2026-11-01', repeat: { freq: 'daily', interval: 1 } })] })
    const next = applyChanges(data, completeTask(data, 'r', ctx)).tasks[1]!
    expect(next.dueDate).toBe('2026-11-30')
  })

  it('can drop the sessions still planned for a finished task, only when asked', () => {
    const data = dataset({ tasks: [task({ id: 'a' })], events: [event({ id: 'e', kind: 'study', taskId: 'a', sessionStatus: 'planned', date: '2026-12-02', start: '18:00', end: '18:30' })] })
    expect(applyChanges(data, completeTask(data, 'a', ctx)).events).toHaveLength(1)
    expect(applyChanges(data, completeTask(data, 'a', { ...ctx, removeFutureSessions: true })).events).toHaveLength(0)
  })

  it('postpones and cancels without deleting', () => {
    const data = dataset({ tasks: [task({ id: 'a', dueDate: '2026-12-01' })] })
    expect(applyChanges(data, postponeTask(data, 'a', '2026-12-03', ctx)).tasks[0]).toMatchObject({ status: 'postponed', preferredDate: '2026-12-03', dueDate: '2026-12-03' })
    expect(applyChanges(data, cancelTask(data, 'a', ctx)).tasks[0]!.status).toBe('cancelled')
  })

  it('filters and sorts by due date, priority and duration', () => {
    const tasks = [
      task({ id: 'a', dueDate: '2026-12-05', priority: 'low', estimatedMin: 20 }),
      task({ id: 'b', dueDate: null, priority: 'high', estimatedMin: 60, category: 'personal' }),
      task({ id: 'c', dueDate: '2026-11-28', priority: 'normal', estimatedMin: null }),
    ]
    expect(sortTasks(tasks, 'due').map((t) => t.id)).toEqual(['c', 'a', 'b'])
    expect(sortTasks(tasks, 'priority').map((t) => t.id)).toEqual(['b', 'c', 'a'])
    expect(sortTasks(tasks, 'duration').map((t) => t.id)).toEqual(['a', 'b', 'c'])
    expect(filterTasks(tasks, { when: 'overdue' }, ctx.today).map((t) => t.id)).toEqual(['c'])
    expect(filterTasks(tasks, { category: 'personal' }, ctx.today).map((t) => t.id)).toEqual(['b'])
  })
})

const exam = (patch: Partial<Exam> = {}): Exam => ({
  id: 'x', title: 'Histoire', subjectId: null, date: '2026-12-10', time: null, notes: '', demo: false,
  topics: [{ id: 't1', title: 'A', reviewed: false }, { id: 't2', title: 'B', reviewed: false }, { id: 't3', title: 'C', reviewed: true }],
  createdAt: ctx.stamp, updatedAt: ctx.stamp, ...patch,
})

describe('exam revision', () => {
  it('spreads the sessions over several days before the exam, skipping reviewed topics', () => {
    const plan = proposeRevisions(exam(), ctx.today)
    expect(plan.map((p) => p.topicId)).toEqual(['t1', 't2', 't1', 't2'])
    expect(new Set(plan.map((p) => p.date)).size).toBe(4)
    expect(plan.every((p) => p.date >= ctx.today && p.date < '2026-12-10')).toBe(true)
  })

  it('creates revision tasks without duplicates', () => {
    const data = dataset({ exams: [exam()] })
    const plan = proposeRevisions(data.exams[0]!, ctx.today)
    const first = revisionTasks(data, data.exams[0]!, plan, { minutes: 30, titleFor: (t) => `Réviser ${t}`, stamp: ctx.stamp })
    const after = applyChanges(data, { put: { tasks: first } })
    expect(first).toHaveLength(4)
    expect(first[0]).toMatchObject({ category: 'revision', examId: 'x', estimatedMin: 30, dueDate: '2026-12-10' })
    expect(revisionTasks(after, after.exams[0]!, plan, { minutes: 30, titleFor: String, stamp: ctx.stamp })).toEqual([])
  })

  it('proposes nothing once the exam is today or past', () => {
    expect(proposeRevisions(exam({ date: ctx.today }), ctx.today)).toEqual([])
  })
})

describe('habits', () => {
  const log = (date: string, status: HabitLog['status'], habitId = 'h'): HabitLog => ({ id: `${habitId}_${date}`, habitId, date, status, demo: false })

  it('distinguishes done, skipped, pending and not scheduled', () => {
    const h = habit({ id: 'h', frequency: 'days', days: [1, 3] })
    const logs = [log('2026-11-30', 'done'), log('2026-12-02', 'skipped')]
    expect(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-07'].map((d) => habitState(h, d, logs))).toEqual(['done', 'not_scheduled', 'skipped', 'pending'])
  })

  it('stops asking for a weekly habit once the weekly target is reached', () => {
    const h = habit({ id: 'h', frequency: 'weekly', timesPerWeek: 2 })
    const logs = [log('2026-11-30', 'done'), log('2026-12-01', 'done')]
    expect(habitState(h, '2026-12-02', logs)).toBe('not_scheduled')
    expect(habitState(h, '2026-12-07', logs)).toBe('pending')
  })

  it('leaves skipped days out of the regularity instead of counting them as failures', () => {
    const h = habit({ id: 'h', startDate: '2026-11-30' })
    expect(regularity(h, [log('2026-11-30', 'done'), log('2026-12-01', 'skipped')], '2026-11-23', '2026-12-02')).toEqual({ done: 1, expected: 2 })
  })

  it('keeps one record per day and can clear it', () => {
    const data = dataset({ habits: [habit({ id: 'h' })] })
    const done = applyChanges(data, setHabitStatus('h', '2026-11-30', 'done'))
    const skipped = applyChanges(done, setHabitStatus('h', '2026-11-30', 'skipped'))
    expect(skipped.habitLogs).toHaveLength(1)
    expect(applyChanges(skipped, setHabitStatus('h', '2026-11-30', null)).habitLogs).toEqual([])
  })
})

const workoutLog = (id: string, date: string) => ({ id, date, workoutId: null, name: 'S', items: [], effort: 3, energy: null, mood: null, notes: '', status: 'interrupted' as const, durationMin: 20, eventId: null, demo: false, createdAt: ctx.stamp, updatedAt: ctx.stamp })

describe('levels', () => {
  it('never rewards more than one workout a day, and rewards an interrupted one too', () => {
    const data = dataset({ workoutLogs: [workoutLog('a', '2026-11-30'), workoutLog('b', '2026-11-30')] })
    expect(computeXp(data).total).toBe(15)
  })

  it('caps the daily count of tasks so overloading a day brings nothing', () => {
    const data = dataset({ tasks: Array.from({ length: 12 }, () => task({ status: 'done', completedDate: '2026-11-30', completedAt: ctx.stamp })) })
    expect(computeXp(data).total).toBe(50)
  })

  it('rewards coming back after a break and never removes points for rest', () => {
    const quiet = computeXp(dataset({ workoutLogs: [workoutLog('a', '2026-11-01')] })).total
    const back = computeXp(dataset({ workoutLogs: [workoutLog('a', '2026-11-01'), workoutLog('b', '2026-11-30')] }))
    expect(back.total).toBe(quiet * 2 + 20)
    expect(back.rules.find((r) => r.id === 'comeback')).toMatchObject({ count: 1, xp: 20 })
  })

  it('needs a little more for each new level', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, into: 0, needed: 80 })
    expect(levelFromXp(80)).toEqual({ level: 2, into: 0, needed: 100 })
    expect(levelFromXp(200)).toEqual({ level: 3, into: 20, needed: 120 })
  })
})

describe('progress', () => {
  it('builds weekly figures from recorded data only', () => {
    const data = dataset({
      tasks: [task({ status: 'done', completedDate: '2026-11-24' })],
      studyLogs: [{ id: 's', date: '2026-12-01', minutes: 40, taskId: null, subjectId: null, eventId: null, demo: false, createdAt: ctx.stamp }],
      workoutLogs: [workoutLog('a', '2026-12-02')],
    })
    const series = weeklySeries(data, ['2026-11-23', '2026-11-30'], '2026-12-06')
    expect(series.map((w) => [w.tasksDone, w.studyMin, w.workouts, w.effortAvg])).toEqual([[1, 0, 0, null], [0, 40, 1, 3]])
  })

  it('splits planned time by type', () => {
    const data = dataset({ events: [event({ kind: 'school', date: '2026-11-30', start: '08:00', end: '16:00' }), event({ kind: 'activity', date: '2026-11-30', start: '17:00', end: '18:00', commuteBeforeMin: 15 })] })
    expect(plannedDistribution(data, '2026-11-30', '2026-12-06')).toMatchObject({ school: 480, activity: 60, commute: 15, study: 0, workout: 0 })
  })
})

describe('reminders', () => {
  const base = () => {
    const data = dataset({
      tasks: [task({ id: 'dm', title: 'DM maths', dueDate: '2026-12-01' })],
      habits: [habit({ id: 'h', title: 'Sac', reminderTime: '20:00' })],
      events: [event({ id: 'club', kind: 'activity', title: 'Club', date: '2026-11-30', start: '17:00', end: '18:00', commuteBeforeMin: 20 })],
      notes: [{ id: 'n', type: 'quick', title: 'secret', body: 'very private', pinned: false, goalDone: false, date: '2026-11-30', demo: false, createdAt: ctx.stamp, updatedAt: ctx.stamp }],
    })
    data.settings.notifications = { ...data.settings.notifications, enabled: true, deadlineTime: '17:30', leadMin: 15, bedtimeLeadMin: 30 }
    return data
  }

  it('prepares deadline, habit, bedtime and activity reminders, never note content', () => {
    const list = remindersForDate(base(), '2026-11-30')
    expect(list.map((r) => [r.type, r.time])).toEqual([['activity', '16:25'], ['deadline', '17:30'], ['habit', '20:00'], ['bedtime', '21:30']])
    expect(JSON.stringify(list)).not.toContain('private')
  })

  it('honours switches and quiet hours that run past midnight', () => {
    const data = base()
    data.settings.notifications.habit = false
    data.settings.notifications.quietStart = '21:00'
    expect(remindersForDate(data, '2026-11-30').map((r) => r.type)).toEqual(['activity', 'deadline'])
    expect(isQuiet('23:00', '22:30', '07:00')).toBe(true)
    expect(isQuiet('06:59', '22:30', '07:00')).toBe(true)
    expect(isQuiet('12:00', '22:30', '07:00')).toBe(false)
    data.settings.notifications.enabled = false
    expect(remindersForDate(data, '2026-11-30')).toEqual([])
  })

  it('delivers each reminder once, only shortly after its time', () => {
    const list = remindersForDate(base(), '2026-11-30')
    const due = dueReminders(list, '17:32', new Set())
    expect(due.map((r) => r.type)).toEqual(['deadline'])
    expect(dueReminders(list, '17:32', new Set(due.map((r) => r.key)))).toEqual([])
  })
})

describe('week copy and day duplication', () => {
  it('copies one-off activities to another week, skipping series, linked sessions and duplicates', () => {
    const data = dataset({
      events: [
        event({ id: 'a', kind: 'activity', title: 'Match', date: '2026-12-02', start: '14:00', end: '16:00' }),
        event({ id: 'series', kind: 'course', date: '2026-11-30', start: '08:00', end: '09:00', recurrence: { weekdays: [1], intervalWeeks: 1, until: null } }),
        event({ id: 'gen', kind: 'study', origin: 'generator', taskId: 'x', date: '2026-12-01', start: '18:00', end: '18:30' }),
      ],
    })
    const result = copyWeek(data, '2026-11-30', '2026-12-14', { newId, stamp: ctx.stamp })
    expect(result.events.map((e) => [e.title, e.date, e.start])).toEqual([['Match', '2026-12-16', '14:00']])
    const after = applyChanges(data, { put: { events: result.events } })
    expect(copyWeek(after, '2026-11-30', '2026-12-14', { newId, stamp: ctx.stamp }).events).toEqual([])
  })

  it('duplicates the school day of the usual week, replacing the target day only', () => {
    const data = dataset({
      events: [
        event({ id: 'mon', kind: 'school', date: '2026-11-30', start: '08:00', end: '16:00', recurrence: { weekdays: [1], intervalWeeks: 1, until: null } }),
        event({ id: 'tuefri', kind: 'school', date: '2026-12-01', start: '09:00', end: '12:00', recurrence: { weekdays: [2, 5], intervalWeeks: 1, until: null } }),
        event({ id: 'club', kind: 'activity', date: '2026-12-01', start: '17:00', end: '18:00', recurrence: { weekdays: [2], intervalWeeks: 1, until: null } }),
      ],
    })
    data.settings.week['1'] = { wake: '06:30', bed: '21:30', commuteToMin: 20, commuteFromMin: 20 }
    const after = applyChanges(data, duplicateUsualDay(data, 1, [2], { newId, stamp: ctx.stamp }))
    expect(after.settings.week['2']).toEqual(after.settings.week['1'])
    expect(after.events.find((e) => e.id === 'tuefri')!.recurrence!.weekdays).toEqual([5])
    expect(after.events.find((e) => e.id === 'club')).toBeDefined()
    const copy = after.events.find((e) => !['mon', 'tuefri', 'club'].includes(e.id))!
    expect(copy).toMatchObject({ start: '08:00', end: '16:00', recurrence: { weekdays: [2] }, date: '2026-12-01' })
  })
})

describe('demo data', () => {
  it('is valid, clearly labelled and can be removed without touching real data', () => {
    const mine = dataset({ tasks: [task({ id: 'mine' })] })
    const withDemo = applyChanges(mine, buildDemoData({ today: ctx.today, language: 'fr', stamp: ctx.stamp }))
    for (const name of COLLECTION_NAMES) for (const row of withDemo[name]) expect(() => zCollections[name].parse(row)).not.toThrow()
    expect(withDemo.tasks.filter((t) => t.demo).every((t) => t.title.startsWith('[Exemple]'))).toBe(true)
    expect(withDemo.events.some((e) => e.demo)).toBe(true)
    const cleaned = applyChanges(withDemo, removeDemoData(withDemo))
    expect(cleaned).toEqual(mine)
  })
})

describe('week copy: one-off lessons', () => {
  it('copies a one-off lesson too, as the screen promises', () => {
    const data = dataset({ events: [event({ id: 'extra', kind: 'course', title: 'Cours exceptionnel', date: '2026-12-02', start: '16:00', end: '17:00' })] })
    expect(copyWeek(data, '2026-11-30', '2026-12-14', { newId, stamp: ctx.stamp }).events.map((e) => [e.kind, e.date])).toEqual([['course', '2026-12-16']])
  })
})
