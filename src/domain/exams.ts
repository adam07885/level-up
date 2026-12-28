import { addDays, dateRange, type ISODate } from '../shared/dates'
import type { Dataset, Exam, Task } from '../shared/schema'

export type RevisionSlot = { date: ISODate; topicId: string | null; pass: number }

/**
 * Spaces revision sessions evenly between today and the eve of the exam. With enough days,
 * every topic comes back a second time, which helps memory more than one long session.
 */
export function proposeRevisions(exam: Exam, today: ISODate): RevisionSlot[] {
  if (exam.date <= today) return []
  const days = dateRange(today, addDays(exam.date, -1))
  let queue: Omit<RevisionSlot, 'date'>[]
  if (!exam.topics.length) {
    queue = Array.from({ length: Math.min(3, days.length) }, (_, i) => ({ topicId: null, pass: i + 1 }))
  } else {
    const remaining = exam.topics.filter((t) => !t.reviewed)
    const passes = days.length >= remaining.length * 2 ? 2 : 1
    queue = Array.from({ length: passes }, (_, p) => remaining.map((t) => ({ topicId: t.id, pass: p + 1 }))).flat()
  }
  // Never more than two sessions on the same day.
  queue = queue.slice(0, days.length * 2)
  return queue.map((slot, i) => ({ ...slot, date: days[Math.floor((i * days.length) / queue.length)]! }))
}

export function revisionTasks(
  data: Dataset,
  exam: Exam,
  slots: RevisionSlot[],
  options: { minutes: number; titleFor: (topic: string | null) => string; stamp: string },
): Task[] {
  const existing = new Set(data.tasks.map((t) => t.id))
  return slots
    .map((slot): Task => {
      const topic = exam.topics.find((t) => t.id === slot.topicId)?.title ?? null
      return {
        id: `rev_${exam.id}_${slot.topicId ?? 'all'}_${slot.pass}`,
        title: options.titleFor(topic).slice(0, 200),
        category: 'revision',
        subjectId: exam.subjectId,
        notes: '',
        dueDate: exam.date,
        dueTime: null,
        priority: 'normal',
        estimatedMin: Math.max(15, options.minutes),
        status: 'todo',
        subtasks: [],
        repeat: null,
        seriesId: null,
        reminder: null,
        preferredDate: slot.date,
        preferredTime: null,
        splittable: false,
        completedAt: null,
        completedDate: null,
        history: [{ at: options.stamp, action: 'created' }],
        examId: exam.id,
        topicId: slot.topicId,
        demo: exam.demo,
        createdAt: options.stamp,
        updatedAt: options.stamp,
      }
    })
    .filter((task) => !existing.has(task.id))
}
