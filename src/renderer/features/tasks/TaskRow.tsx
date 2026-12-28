import { Check, CalendarClock, Pencil, Trash2 } from 'lucide-react'
import { isOpenTask, isOverdue } from '../../../domain/tasks'
import type { Task } from '../../../shared/schema'
import { Badge, IconButton } from '../../components/ui'
import { useStore } from '../../state/store'
import { categoryLabel } from '../labels'
import { useTaskActions } from './useTaskActions'

export function TaskRow({ task, compact }: { task: Task; compact?: boolean }) {
  const { data, t, fmt, today, openEditor } = useStore()
  const actions = useTaskActions()
  const subject = data.subjects.find((s) => s.id === task.subjectId)
  const open = isOpenTask(task)
  const done = task.status === 'done'
  const steps = task.subtasks.length ? t.tasks.stepCount(task.subtasks.filter((s) => s.done).length, task.subtasks.length) : null

  return (
    <li className={`task-row${open ? '' : ' is-closed'}`}>
      <button
        type="button"
        className={`task-check${done ? ' is-checked' : ''}`}
        aria-pressed={done}
        aria-label={open ? t.tasks.complete(task.title) : `${t.tasks.reopen} — ${task.title}`}
        title={open ? t.tasks.complete(task.title) : t.tasks.reopen}
        onClick={() => void (open ? actions.complete(task) : actions.reopen(task))}
      >
        {done && <Check aria-hidden="true" size={15} />}
      </button>
      <button type="button" className="task-main" onClick={() => openEditor({ type: 'task', id: task.id })}>
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          <span>{categoryLabel(t, data, task.category)}</span>
          {subject && <span className="subject-tag"><i style={{ background: subject.color }} aria-hidden="true" />{subject.name}</span>}
          {task.dueDate && <span>{t.tasks.due(fmt.date(task.dueDate, 'medium'))}{task.dueTime ? ` ${task.dueTime}` : ''}</span>}
          {task.estimatedMin && <span>{fmt.duration(task.estimatedMin)}</span>}
          {steps && <span>{steps}</span>}
          {task.priority === 'high' && open && <Badge tone="accent">{t.tasks.priority} : {t.priority.high}</Badge>}
          {task.status !== 'todo' && <Badge tone={done ? 'ok' : 'neutral'}>{t.status[task.status]}</Badge>}
          {isOverdue(task, today) && <Badge tone="warn" icon={CalendarClock}>{t.tasks.overdueLabel}</Badge>}
        </span>
      </button>
      {!compact && (
        <span className="task-actions">
          {open && <IconButton icon={CalendarClock} label={`${t.tasks.postpone} — ${task.title}`} onClick={() => openEditor({ type: 'postpone', id: task.id })} />}
          <IconButton icon={Pencil} label={`${t.common.edit} — ${task.title}`} onClick={() => openEditor({ type: 'task', id: task.id })} />
          <IconButton icon={Trash2} label={`${t.common.delete} — ${task.title}`} onClick={() => void actions.remove(task)} />
        </span>
      )}
    </li>
  )
}
