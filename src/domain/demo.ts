/** Sample data, created only on request. Every record is flagged and its title is prefixed. */
import { addDays, startOfWeek, type ISODate } from '../shared/dates'
import {
  COLLECTION_NAMES, zEvent, zExam, zHabit, zHabitLog, zNote, zStudyLog, zSubject, zTask, zWorkoutLog,
  type Dataset, type Language,
} from '../shared/schema'
import type { ChangeSet } from './changes'

const TEXT = {
  fr: {
    mark: '[Exemple]', maths: 'Maths', french: 'Français', history: 'Histoire-géo', lessons: 'Cours', club: 'Club de basket',
    exercises: 'Exercices de maths p. 42', essay: 'Rédaction de français', map: 'Carte à compléter', room: 'Ranger le bureau',
    read: 'Lire le sujet', plan: 'Faire un plan', write: 'Rédiger', exam: 'Contrôle d’histoire', topics: ['Chapitre 1', 'Chapitre 2', 'Repères à connaître'],
    bag: 'Préparer mon sac', reading: 'Lire un peu', stretch: 'Mobilité douce', workout: 'Séance générale', noteTitle: 'Ma prochaine petite étape',
    note: 'Ceci est une note d’exemple. Tu peux la supprimer.', goal: 'Rendre mes devoirs à l’heure',
  },
  en: {
    mark: '[Sample]', maths: 'Maths', french: 'French', history: 'History and geography', lessons: 'Lessons', club: 'Basketball club',
    exercises: 'Maths exercises p. 42', essay: 'French essay', map: 'Map to complete', room: 'Tidy my desk',
    read: 'Read the topic', plan: 'Write an outline', write: 'Write it', exam: 'History test', topics: ['Chapter 1', 'Chapter 2', 'Key facts'],
    bag: 'Pack my bag', reading: 'Read a little', stretch: 'Gentle mobility', workout: 'General session', noteTitle: 'My next small step',
    note: 'This is a sample note. You can delete it.', goal: 'Hand in my homework on time',
  },
} as const

export function buildDemoData(options: { today: ISODate; language: Language; stamp: string }): ChangeSet {
  const { today, stamp } = options
  const text = TEXT[options.language]
  const label = (value: string) => `${text.mark} ${value}`
  const common = { demo: true, createdAt: stamp, updatedAt: stamp }
  const monday = startOfWeek(addDays(today, -14))
  const at = (offset: number) => addDays(today, offset)

  const subjects = [
    zSubject.parse({ id: 'demo-maths', name: label(text.maths), color: '#3b82f6', demo: true }),
    zSubject.parse({ id: 'demo-french', name: label(text.french), color: '#a855f7', demo: true }),
    zSubject.parse({ id: 'demo-history', name: label(text.history), color: '#f59e0b', demo: true }),
  ]
  const events = [
    zEvent.parse({ ...common, id: 'demo-school', kind: 'school', title: label(text.lessons), date: monday, start: '08:00', end: '16:30', recurrence: { weekdays: [1, 2, 4, 5] }, origin: 'usual-week' }),
    zEvent.parse({ ...common, id: 'demo-school-wed', kind: 'school', title: label(text.lessons), date: addDays(monday, 2), start: '08:00', end: '12:00', recurrence: { weekdays: [3] }, origin: 'usual-week' }),
    zEvent.parse({ ...common, id: 'demo-club', kind: 'activity', title: label(text.club), date: addDays(monday, 2), start: '14:30', end: '16:00', recurrence: { weekdays: [3] }, isSport: true, commuteBeforeMin: 20, commuteAfterMin: 20 }),
  ]
  const tasks = [
    zTask.parse({ ...common, id: 'demo-task-maths', title: label(text.exercises), category: 'homework', subjectId: 'demo-maths', dueDate: at(2), estimatedMin: 40, priority: 'high' }),
    zTask.parse({ ...common, id: 'demo-task-essay', title: label(text.essay), category: 'homework', subjectId: 'demo-french', dueDate: at(6), estimatedMin: 120, subtasks: [text.read, text.plan, text.write].map((title, i) => ({ id: `demo-step-${i}`, title, done: i === 0 })) }),
    zTask.parse({ ...common, id: 'demo-task-map', title: label(text.map), category: 'homework', subjectId: 'demo-history', dueDate: at(4), estimatedMin: 25 }),
    zTask.parse({ ...common, id: 'demo-task-room', title: label(text.room), category: 'personal', estimatedMin: 20, priority: 'low' }),
    ...[-8, -6, -2, -1].map((offset, i) => zTask.parse({ ...common, id: `demo-task-done-${i}`, title: label(`${text.exercises} (${i + 1})`), category: 'homework', subjectId: 'demo-maths', status: 'done', estimatedMin: 30, completedAt: stamp, completedDate: at(offset) })),
  ]
  const exams = [
    zExam.parse({ ...common, id: 'demo-exam', title: label(text.exam), subjectId: 'demo-history', date: at(9), topics: text.topics.map((title, i) => ({ id: `demo-topic-${i}`, title, reviewed: false })) }),
  ]
  const habits = [
    zHabit.parse({ ...common, id: 'demo-habit-bag', title: label(text.bag), category: 'school', frequency: 'days', days: [1, 2, 3, 4, 7], reminderTime: '20:30', startDate: monday }),
    zHabit.parse({ ...common, id: 'demo-habit-read', title: label(text.reading), category: 'routine', frequency: 'weekly', timesPerWeek: 3, startDate: monday }),
    zHabit.parse({ ...common, id: 'demo-habit-stretch', title: label(text.stretch), category: 'movement', frequency: 'days', days: [2, 5], startDate: monday }),
  ]
  const habitLogs = [-12, -11, -9, -6, -5, -4, -2, -1].flatMap((offset, i) => {
    const habit = habits[i % habits.length]!
    return [zHabitLog.parse({ id: `${habit.id}_${at(offset)}`, habitId: habit.id, date: at(offset), status: i === 4 ? 'skipped' : 'done', demo: true })]
  })
  const studyLogs = [-9, -8, -6, -2, -1].map((offset, i) =>
    zStudyLog.parse({ id: `demo-study-${i}`, date: at(offset), minutes: 25 + (i % 3) * 10, subjectId: 'demo-maths', demo: true, createdAt: stamp }),
  )
  const workoutLogs = [-10, -6, -3].map((offset, i) =>
    zWorkoutLog.parse({ ...common, id: `demo-workout-${i}`, date: at(offset), workoutId: 'builtin:general', name: label(text.workout), effort: 2 + (i % 2), status: i === 1 ? 'modified' : 'completed', durationMin: 20 }),
  )
  const notes = [
    zNote.parse({ ...common, id: 'demo-note', type: 'quick', title: label(text.noteTitle), body: text.note, date: at(-1) }),
    zNote.parse({ ...common, id: 'demo-goal', type: 'goal', title: label(text.goal), body: '', date: at(-5) }),
  ]
  return { put: { subjects, events, tasks, exams, habits, habitLogs, studyLogs, workoutLogs, notes } }
}

export function hasDemoData(data: Dataset): boolean {
  return COLLECTION_NAMES.some((name) => data[name].some((row) => row.demo))
}

export function removeDemoData(data: Dataset): ChangeSet {
  const demoTasks = new Set(data.tasks.filter((t) => t.demo).map((t) => t.id))
  const demoHabits = new Set(data.habits.filter((h) => h.demo).map((h) => h.id))
  const remove: Record<string, string[]> = {}
  for (const name of COLLECTION_NAMES) {
    const ids = data[name].filter((row) => row.demo).map((row) => row.id)
    if (ids.length) remove[name] = ids
  }
  // History the user added on top of sample records goes with them.
  const logs = data.studyLogs.filter((l) => l.taskId && demoTasks.has(l.taskId)).map((l) => l.id)
  const checks = data.habitLogs.filter((l) => demoHabits.has(l.habitId)).map((l) => l.id)
  if (logs.length) remove.studyLogs = [...new Set([...(remove.studyLogs ?? []), ...logs])]
  if (checks.length) remove.habitLogs = [...new Set([...(remove.habitLogs ?? []), ...checks])]
  return { remove }
}
