/** Pure reminder computation, shared by the in-app list and the Windows notifications. */
import { addDays, minToTime, timeToMin, type ISODate, type TimeStr } from '../shared/dates'
import type { Dataset } from '../shared/schema'
import { habitState } from './habits'
import { isOpenTask } from './planner'
import { expandEvents } from './recurrence'
import { sleepFor } from './timeline'

export type ReminderType = 'deadline' | 'task' | 'habit' | 'bedtime' | 'activity'

export type Reminder = {
  key: string
  type: ReminderType
  date: ISODate
  time: TimeStr
  /** Title of the task, habit or event. Never the content of a note. */
  subject: string
  /** What the subject refers to, so the text can be translated. */
  source: 'task' | 'exam' | 'session' | 'habit' | 'sleep' | 'event'
  /** Time of the thing being announced. */
  at?: TimeStr
}

export function isQuiet(time: TimeStr, start: TimeStr, end: TimeStr): boolean {
  if (start === end) return false
  return start < end ? time >= start && time < end : time >= start || time < end
}

export function remindersForDate(data: Dataset, date: ISODate): Reminder[] {
  const prefs = data.settings.notifications
  if (!prefs.enabled) return []
  const list: Reminder[] = []
  const add = (reminder: Omit<Reminder, 'date' | 'time'> & { minutes: number }) => {
    const { minutes, ...rest } = reminder
    if (minutes >= 0 && minutes < 24 * 60) list.push({ ...rest, date, time: minToTime(minutes) })
  }

  if (prefs.deadline) {
    const tomorrow = addDays(date, 1)
    for (const task of data.tasks.filter((t) => isOpenTask(t) && t.dueDate === tomorrow)) {
      add({ key: `deadline:${task.id}:${date}`, type: 'deadline', source: 'task', subject: task.title, minutes: timeToMin(prefs.deadlineTime) })
    }
    for (const exam of data.exams.filter((e) => e.date === tomorrow)) {
      add({ key: `exam:${exam.id}:${date}`, type: 'deadline', source: 'exam', subject: exam.title, minutes: timeToMin(prefs.deadlineTime) })
    }
  }

  const occurrences = expandEvents(data, date, date).filter((o) => o.event.sessionStatus !== 'skipped' && o.event.sessionStatus !== 'done')

  if (prefs.task) {
    for (const { key, event } of occurrences.filter((o) => o.event.kind === 'study')) {
      add({ key: `session:${key}`, type: 'task', source: 'session', subject: event.title, at: event.start, minutes: timeToMin(event.start) - prefs.leadMin })
    }
    for (const task of data.tasks.filter((t) => isOpenTask(t) && t.reminder?.date === date)) {
      add({ key: `custom:${task.id}:${date}:${task.reminder!.time}`, type: 'task', source: 'task', subject: task.title, minutes: timeToMin(task.reminder!.time) })
    }
  }

  if (prefs.habit) {
    for (const habit of data.habits.filter((h) => h.active && h.reminderTime)) {
      if (habitState(habit, date, data.habitLogs) !== 'pending') continue
      add({ key: `habit:${habit.id}:${date}`, type: 'habit', source: 'habit', subject: habit.title, minutes: timeToMin(habit.reminderTime!) })
    }
  }

  if (prefs.bedtime) {
    const { bed } = sleepFor(data, date)
    add({ key: `bed:${date}`, type: 'bedtime', source: 'sleep', subject: '', at: bed, minutes: timeToMin(bed) - prefs.bedtimeLeadMin })
  }

  if (prefs.activity) {
    for (const { key, event } of occurrences.filter((o) => ['activity', 'event', 'workout'].includes(o.event.kind))) {
      add({ key: `activity:${key}`, type: 'activity', source: 'event', subject: event.title, at: event.start, minutes: timeToMin(event.start) - event.commuteBeforeMin - prefs.leadMin })
    }
  }

  return list
    .filter((r) => !(prefs.quietEnabled && isQuiet(r.time, prefs.quietStart, prefs.quietEnd)))
    .sort((a, b) => a.time.localeCompare(b.time))
}

/** Reminders whose time has just passed (within `windowMin`) and that were not delivered yet. */
export function dueReminders(list: Reminder[], now: TimeStr, delivered: Set<string>, windowMin = 10): Reminder[] {
  const minutes = timeToMin(now)
  return list.filter((r) => {
    const late = minutes - timeToMin(r.time)
    return late >= 0 && late < windowMin && !delivered.has(r.key)
  })
}
