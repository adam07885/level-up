import { addDays, addMonths, diffDays, type ISODate } from '../shared/dates'
import type { Priority, Task, TaskStatus, Dataset } from '../shared/schema'
import type { ChangeSet } from './changes'
import { isOpenTask } from './planner'

export { isOpenTask }

type Context = { stamp: string; today: ISODate; removeFutureSessions?: boolean }

export function nextRepeatDate(date: ISODate, repeat: NonNullable<Task['repeat']>): ISODate {
  if (repeat.freq === 'monthly') return addMonths(date, repeat.interval)
  return addDays(date, repeat.interval * (repeat.freq === 'weekly' ? 7 : 1))
}

function withHistory(task: Task, action: Task['history'][number]['action'], stamp: string): Task {
  return { ...task, history: [...task.history, { at: stamp, action }].slice(-200), updatedAt: stamp }
}

const find = (data: Dataset, id: string) => data.tasks.find((t) => t.id === id)

/**
 * The next copy of a repeating task. Its id is derived from the series and the date, so the
 * same occurrence can never be created twice, however often the app is restarted.
 */
function nextInstance(data: Dataset, task: Task, context: Context): Task | null {
  if (!task.repeat) return null
  const anchor = task.dueDate ?? task.preferredDate ?? context.today
  let next = nextRepeatDate(anchor, task.repeat)
  while (next < context.today) next = nextRepeatDate(next, task.repeat)
  const seriesId = task.seriesId ?? task.id
  const id = `${seriesId}@${next}`
  if (find(data, id)) return null
  const delta = diffDays(anchor, next)
  const shift = (date: ISODate | null) => (date ? addDays(date, delta) : null)
  return {
    ...task,
    id,
    seriesId,
    status: 'todo',
    dueDate: task.dueDate ? next : null,
    preferredDate: task.dueDate ? shift(task.preferredDate) : next,
    reminder: task.reminder ? { ...task.reminder, date: shift(task.reminder.date)! } : null,
    subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    completedAt: null,
    completedDate: null,
    history: [{ at: context.stamp, action: 'created' }],
    createdAt: context.stamp,
    updatedAt: context.stamp,
  }
}

export function futureSessions(data: Dataset, taskId: string, today: ISODate) {
  return data.events.filter((e) => e.taskId === taskId && e.sessionStatus === 'planned' && e.date >= today)
}

function closeTask(data: Dataset, id: string, status: 'done' | 'cancelled', context: Context): ChangeSet {
  const task = find(data, id)
  if (!task || task.status === status) return {}
  const closed: Task = {
    ...withHistory(task, status === 'done' ? 'completed' : 'cancelled', context.stamp),
    status,
    completedAt: status === 'done' ? context.stamp : null,
    completedDate: status === 'done' ? context.today : null,
  }
  const next = nextInstance(data, task, context)
  const dropped = context.removeFutureSessions ? futureSessions(data, id, context.today).map((e) => e.id) : []
  return { put: { tasks: next ? [closed, next] : [closed] }, remove: { events: dropped } }
}

export const completeTask = (data: Dataset, id: string, context: Context) => closeTask(data, id, 'done', context)
export const cancelTask = (data: Dataset, id: string, context: Context) => closeTask(data, id, 'cancelled', context)

export function reopenTask(data: Dataset, id: string, context: Context): ChangeSet {
  const task = find(data, id)
  if (!task) return {}
  return { put: { tasks: [{ ...withHistory(task, 'reopened', context.stamp), status: 'todo', completedAt: null, completedDate: null }] } }
}

export function postponeTask(data: Dataset, id: string, date: ISODate, context: Context): ChangeSet {
  const task = find(data, id)
  if (!task) return {}
  const dueDate = task.dueDate && task.dueDate < date ? date : task.dueDate
  return { put: { tasks: [{ ...withHistory(task, 'postponed', context.stamp), status: 'postponed', preferredDate: date, preferredTime: null, dueDate }] } }
}

export const isOverdue = (task: Task, today: ISODate) => isOpenTask(task) && task.dueDate !== null && task.dueDate < today

/** The day a task is attached to: the day the user wants to work on it, else its due date. */
export const taskDay = (task: Task): ISODate | null => task.preferredDate ?? task.dueDate

export type TaskFilters = {
  when?: 'all' | 'today' | 'week' | 'overdue' | 'nodate'
  category?: string
  subjectId?: string
  priority?: Priority
  status?: TaskStatus | 'open'
  query?: string
}

export function filterTasks(tasks: Task[], filters: TaskFilters, today: ISODate): Task[] {
  const query = filters.query?.trim().toLocaleLowerCase()
  return tasks.filter((task) => {
    const day = taskDay(task)
    if (filters.category && task.category !== filters.category) return false
    if (filters.subjectId && task.subjectId !== filters.subjectId) return false
    if (filters.priority && task.priority !== filters.priority) return false
    if (filters.status === 'open' && !isOpenTask(task)) return false
    if (filters.status && filters.status !== 'open' && task.status !== filters.status) return false
    if (query && !`${task.title} ${task.notes}`.toLocaleLowerCase().includes(query)) return false
    switch (filters.when) {
      case 'today':
        return day === today || task.dueDate === today
      case 'week':
        return [day, task.dueDate].some((d) => d !== null && d >= today && d <= addDays(today, 6))
      case 'overdue':
        return isOverdue(task, today)
      case 'nodate':
        return day === null
      default:
        return true
    }
  })
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 }
const byDue = (a: Task, b: Task) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
const byPriority = (a: Task, b: Task) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]

export function sortTasks(tasks: Task[], order: 'due' | 'priority' | 'duration'): Task[] {
  const compare = {
    due: (a: Task, b: Task) => byDue(a, b) || byPriority(a, b),
    priority: (a: Task, b: Task) => byPriority(a, b) || byDue(a, b),
    duration: (a: Task, b: Task) => (a.estimatedMin ?? 99999) - (b.estimatedMin ?? 99999) || byDue(a, b),
  }[order]
  return [...tasks].sort(compare)
}

export function groupByDay(tasks: Task[]): { date: ISODate | null; tasks: Task[] }[] {
  const groups = new Map<ISODate | null, Task[]>()
  for (const task of tasks) {
    const day = taskDay(task)
    groups.set(day, [...(groups.get(day) ?? []), task])
  }
  return [...groups]
    .map(([date, list]) => ({ date, tasks: list }))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
}
