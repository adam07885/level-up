import { cancelTask, completeTask, futureSessions, reopenTask } from '../../../domain/tasks'
import type { Task } from '../../../shared/schema'
import { useStore } from '../../state/store'

export function useTaskActions() {
  const { data, t, fmt, today, stamp, commit, ask, confirm } = useStore()

  const close = async (task: Task, status: 'done' | 'cancelled') => {
    let removeFutureSessions = false
    const sessions = futureSessions(data, task.id, today)
    if (sessions.length) {
      const answer = await ask({
        title: t.tasks.sessionsTitle,
        body: t.tasks.sessionsQuestion(sessions.length),
        actions: [
          { id: 'keep', label: t.tasks.sessionsKeep, variant: 'secondary' },
          { id: 'remove', label: t.tasks.sessionsRemove, variant: 'primary' },
        ],
      })
      if (!answer) return false
      removeFutureSessions = answer === 'remove'
    }
    const run = status === 'done' ? completeTask : cancelTask
    const changes = run(data, task.id, { stamp: stamp(), today, removeFutureSessions })
    const next = changes.put?.tasks?.find((x) => x.id !== task.id)
    const nextDate = next?.dueDate ?? next?.preferredDate
    const base = status === 'done' ? t.tasks.completed(task.title) : t.tasks.cancelled
    return commit(changes, { message: nextDate ? `${base} ${t.tasks.nextCreated(fmt.date(nextDate, 'long'))}` : base, undo: true })
  }

  return {
    complete: (task: Task) => close(task, 'done'),
    cancel: (task: Task) => close(task, 'cancelled'),
    reopen: (task: Task) => commit(reopenTask(data, task.id, { stamp: stamp(), today }), { message: t.toasts.saved, undo: true }),
    start: (task: Task) => commit({ put: { tasks: [{ ...task, status: 'in_progress', updatedAt: stamp() }] } }),
    async remove(task: Task) {
      if (!(await confirm(t.tasks.deleteTitle, t.tasks.deleteBody(task.title), t.common.delete))) return false
      const sessions = futureSessions(data, task.id, today).map((e) => e.id)
      return commit({ remove: { tasks: [task.id], events: sessions } }, { message: t.toasts.deleted, undo: true })
    },
  }
}
