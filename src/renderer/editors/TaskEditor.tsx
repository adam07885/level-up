import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { loggedMinutesForTask, plannedMinutesForTask } from '../../domain/planner'
import { applyChanges, mergeChanges, type ChangeSet } from '../../domain/changes'
import { cancelTask, completeTask, postponeTask } from '../../domain/tasks'
import { addDays } from '../../shared/dates'
import { PRIORITIES, TASK_STATUSES, zStudyLog, zTask, type Task } from '../../shared/schema'
import { DateField, INVALID, NumberField, TimeField } from '../components/fields'
import { Button, Checkbox, IconButton, Modal, Segmented, Select, TextArea, TextField, useDirty } from '../components/ui'
import { categoryOptions, subjectOptions } from '../features/labels'
import { useTaskActions } from '../features/tasks/useTaskActions'
import { useStore, type EditorState } from '../state/store'

function blankTask(id: string, stamp: string, defaults: Partial<Task>): Task {
  return {
    id, title: '', category: 'homework', subjectId: null, notes: '', dueDate: null, dueTime: null, priority: 'normal',
    estimatedMin: 30, status: 'todo', subtasks: [], repeat: null, seriesId: null, reminder: null, preferredDate: null,
    preferredTime: null, splittable: true, completedAt: null, completedDate: null,
    history: [{ at: stamp, action: 'created' }], examId: null, topicId: null, demo: false, createdAt: stamp, updatedAt: stamp,
    ...defaults,
  }
}

type Errors = Partial<Record<'title' | 'due' | 'dueTime' | 'estimate' | 'preferred' | 'preferredTime' | 'reminder' | 'interval', string>>

export function TaskEditor({ state }: { state: Extract<EditorState, { type: 'task' }> }) {
  const { data, t, fmt, today, commit, closeEditor, newId, stamp, openEditor } = useStore()
  const actions = useTaskActions()
  const existing = data.tasks.find((x) => x.id === state.id)
  const [draft, setDraft] = useState<Task>(() => existing ?? blankTask(newId(), stamp(), state.defaults ?? {}))
  const [reminderOn, setReminderOn] = useState(!!draft.reminder)
  const [errors, setErrors] = useState<Errors>({})
  const [newStep, setNewStep] = useState('')
  const dirty = useDirty(draft)
  const set = (patch: Partial<Task>) => setDraft((d) => ({ ...d, ...patch }))
  const optional = (v: string) => (v === '' ? null : v)

  const save = async () => {
    const found: Errors = {}
    if (!draft.title.trim()) found.title = t.validation.required
    if (draft.dueDate === INVALID) found.due = t.validation.date
    if (draft.dueTime === INVALID) found.dueTime = t.validation.time
    if (draft.preferredDate === INVALID) found.preferred = t.validation.date
    if (draft.preferredTime === INVALID) found.preferredTime = t.validation.time
    if (draft.estimatedMin !== null && Number.isNaN(draft.estimatedMin)) found.estimate = t.validation.range(5, 1200)
    if (draft.repeat && Number.isNaN(draft.repeat.interval)) found.interval = t.validation.range(1, 12)
    if (reminderOn && (!draft.reminder?.date || !draft.reminder.time || draft.reminder.date === INVALID || draft.reminder.time === INVALID)) {
      found.reminder = t.validation.required
    }
    setErrors(found)
    if (Object.keys(found).length) return
    const status = draft.status
    const closing = existing && status !== existing.status && (status === 'done' || status === 'cancelled') ? status : null
    const parsed = zTask.safeParse({
      ...draft,
      // Closing goes through the domain rules below (history, next repeat); reopening clears the completion.
      status: closing ? existing!.status : status,
      ...(status === 'done' ? {} : { completedAt: null, completedDate: null }),
      dueTime: draft.dueDate ? draft.dueTime : null,
      preferredTime: draft.preferredDate ? draft.preferredTime : null,
      reminder: reminderOn ? draft.reminder : null,
      updatedAt: stamp(),
    })
    if (!parsed.success) {
      setErrors({ title: t.validation.invalid })
      return
    }
    let changes: ChangeSet = { put: { tasks: [parsed.data] } }
    if (closing) {
      const edited = applyChanges(data, changes)
      const close = closing === 'done' ? completeTask : cancelTask
      changes = mergeChanges(changes, close(edited, parsed.data.id, { stamp: stamp(), today }))
    }
    if (await commit(changes, { message: t.toasts.saved, undo: !!closing })) closeEditor()
  }

  const addStep = () => {
    if (!newStep.trim()) return
    set({ subtasks: [...draft.subtasks, { id: newId(), title: newStep.trim(), done: false }] })
    setNewStep('')
  }

  const spent = existing ? loggedMinutesForTask(data, existing.id) : 0
  const planned = existing ? plannedMinutesForTask(data, existing.id, today) : 0
  const open = existing && existing.status !== 'done' && existing.status !== 'cancelled'

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.tasks.editTask : draft.category === 'homework' ? t.tasks.newHomework : t.tasks.newTask}
      size="large"
      onClose={closeEditor}
      footer={
        <>
          {existing && (
            <Button variant="ghost" className="foot-start danger-text" icon={Trash2} onClick={async () => { if (await actions.remove(existing)) closeEditor() }}>
              {t.common.delete}
            </Button>
          )}
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={save}>{t.common.save}</Button>
        </>
      }
    >
      {existing && dirty && <p className="field-hint" role="status">{t.tasks.saveFirst}</p>}
      {existing && !dirty && (
        <div className="quick-actions">
          {open ? (
            <>
              <Button small onClick={async () => { if (await actions.complete(existing)) closeEditor() }}>{t.common.done}</Button>
              <Button small onClick={() => openEditor({ type: 'postpone', id: existing.id })}>{t.tasks.postpone}</Button>
              <Button small onClick={() => openEditor({ type: 'logTime', id: existing.id })}>{t.tasks.logTime}</Button>
              <Button small onClick={async () => { if (await actions.cancel(existing)) closeEditor() }}>{t.tasks.cancelTask}</Button>
            </>
          ) : (
            <Button small onClick={async () => { await actions.reopen(existing); closeEditor() }}>{t.tasks.reopen}</Button>
          )}
          <span className="muted">
            {[spent > 0 && t.tasks.spent(fmt.duration(spent)), planned > 0 && t.tasks.planned(fmt.duration(planned))].filter(Boolean).join(' · ')}
          </span>
        </div>
      )}
      <div className="form-grid">
        <TextField className="span-2" label={t.common.title} value={draft.title} onChange={(title) => set({ title })} error={errors.title} autoFocus />
        <Select label={t.tasks.category} value={draft.category} onChange={(category) => set({ category })} options={categoryOptions(t, data)} />
        <Select label={t.common.subject} value={draft.subjectId ?? ''} onChange={(v) => set({ subjectId: optional(v) })} options={subjectOptions(t, data)} />
        <DateField label={t.tasks.dueDate} value={draft.dueDate ?? ''} onChange={(v) => set({ dueDate: optional(v) })} error={errors.due} clearable />
        <TimeField label={`${t.tasks.dueTime} (${t.common.optional})`} value={draft.dueTime ?? ''} onChange={(v) => set({ dueTime: optional(v) })} error={errors.dueTime} />
        <NumberField strict allowEmpty label={t.tasks.estimate} value={draft.estimatedMin} min={5} max={1200} step={5} onChange={(estimatedMin) => set({ estimatedMin })} error={errors.estimate} />
        {existing && (
          <Select label={t.tasks.status} value={draft.status} onChange={(status) => set({ status })} options={TASK_STATUSES.map((value) => ({ value, label: t.status[value] }))} />
        )}
        <Segmented legend={t.tasks.priority} value={draft.priority} onChange={(priority) => set({ priority })} options={PRIORITIES.map((value) => ({ value, label: t.priority[value] }))} />
        <div className="span-2">
          <Checkbox checked={draft.splittable} onChange={(splittable) => set({ splittable })} label={t.tasks.splittable} hint={t.tasks.splittableHelp} />
        </div>

        <fieldset className="span-2 group">
          <legend>{t.tasks.preferred}</legend>
          <div className="form-grid">
            <DateField label={t.tasks.preferredDate} value={draft.preferredDate ?? ''} onChange={(v) => set({ preferredDate: optional(v) })} error={errors.preferred} clearable />
            <TimeField label={t.tasks.preferredTime} value={draft.preferredTime ?? ''} onChange={(v) => set({ preferredTime: optional(v) })} error={errors.preferredTime} />
          </div>
        </fieldset>

        <fieldset className="span-2 group">
          <legend>{t.tasks.subtasks}</legend>
          <ul className="plain-list">
            {draft.subtasks.map((step) => (
              <li key={step.id} className="step-row">
                <Checkbox checked={step.done} label={step.title} onChange={(done) => set({ subtasks: draft.subtasks.map((s) => (s.id === step.id ? { ...s, done } : s)) })} />
                <IconButton icon={Trash2} label={`${t.common.remove} — ${step.title}`} onClick={() => set({ subtasks: draft.subtasks.filter((s) => s.id !== step.id) })} />
              </li>
            ))}
          </ul>
          <div className="inline-add">
            <TextField label={t.tasks.subtaskName} value={newStep} onChange={setNewStep} />
            <Button icon={Plus} onClick={addStep} disabled={!newStep.trim()}>{t.tasks.addSubtask}</Button>
          </div>
        </fieldset>

        <Select
          label={t.tasks.repeat}
          value={draft.repeat?.freq ?? 'none'}
          hint={draft.repeat ? t.tasks.repeatHelp : undefined}
          onChange={(freq) => set({ repeat: freq === 'none' ? null : { freq: freq as 'daily', interval: draft.repeat?.interval || 1 } })}
          options={[
            { value: 'none', label: t.tasks.repeatNone }, { value: 'daily', label: t.tasks.repeatDaily },
            { value: 'weekly', label: t.tasks.repeatWeekly }, { value: 'monthly', label: t.tasks.repeatMonthly },
          ]}
        />
        {draft.repeat ? (
          <NumberField strict label={t.tasks.repeatEvery} value={draft.repeat.interval} min={1} max={12} onChange={(v) => set({ repeat: { ...draft.repeat!, interval: v ?? 1 } })} error={errors.interval} />
        ) : <span />}

        <div className="span-2">
          <Checkbox
            checked={reminderOn}
            label={t.tasks.reminder}
            hint={t.tasks.reminderHelp}
            onChange={(on) => {
              setReminderOn(on)
              if (on && !draft.reminder) set({ reminder: { date: draft.dueDate && draft.dueDate !== INVALID && draft.dueDate > today ? addDays(draft.dueDate, -1) : today, time: '17:30' } })
            }}
          />
        </div>
        {reminderOn && draft.reminder && (
          <>
            <DateField label={t.tasks.reminderDate} value={draft.reminder.date} onChange={(date) => set({ reminder: { ...draft.reminder!, date } })} error={errors.reminder} />
            <TimeField label={t.tasks.reminderTime} value={draft.reminder.time} onChange={(time) => set({ reminder: { ...draft.reminder!, time } })} />
          </>
        )}
        <TextArea className="span-2" label={t.common.notes} value={draft.notes} onChange={(notes) => set({ notes })} rows={3} />
      </div>
      {existing && existing.history.length > 0 && (
        <details className="history">
          <summary>{t.tasks.history}</summary>
          <ul className="plain-list">
            {existing.history.map((entry, i) => (
              <li key={i}>{t.tasks.historyActions[entry.action]} — {fmt.dateTime(entry.at)}</li>
            ))}
          </ul>
        </details>
      )}
    </Modal>
  )
}

export function PostponeDialog({ id }: { id: string }) {
  const { data, t, fmt, today, commit, closeEditor, stamp } = useStore()
  const task = data.tasks.find((x) => x.id === id)
  const [date, setDate] = useState(addDays(today, 1))
  const [error, setError] = useState<string | null>(null)
  if (!task) return null
  const save = async () => {
    if (!date || date === INVALID || date < today) return setError(t.validation.date)
    if (await commit(postponeTask(data, id, date, { stamp: stamp(), today }), { message: t.tasks.postponed(fmt.date(date, 'long')), undo: true })) closeEditor()
  }
  return (
    <Modal title={t.tasks.postponeTitle} size="small" onClose={closeEditor} footer={<><Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button><Button variant="primary" onClick={save}>{t.tasks.postpone}</Button></>}>
      <p className="strong">{task.title}</p>
      <DateField label={t.tasks.newDate} value={date} onChange={setDate} error={error} hint={t.tasks.postponeHelp} />
    </Modal>
  )
}

export function LogTimeDialog({ id }: { id: string }) {
  const { data, t, today, commit, closeEditor, newId, stamp } = useStore()
  const task = data.tasks.find((x) => x.id === id)
  const [date, setDate] = useState(today)
  const [minutes, setMinutes] = useState<number | null>(25)
  const [error, setError] = useState<string | null>(null)
  if (!task) return null
  const save = async () => {
    const parsed = zStudyLog.safeParse({ id: newId(), date, minutes, taskId: task.id, subjectId: task.subjectId, demo: task.demo, createdAt: stamp() })
    if (!parsed.success) return setError(date === INVALID ? t.validation.date : t.validation.range(1, 480))
    const started = task.status === 'todo' ? [{ ...task, status: 'in_progress' as const, updatedAt: stamp() }] : []
    if (await commit({ put: { studyLogs: [parsed.data], tasks: started } }, { message: t.tasks.timeLogged, undo: true })) closeEditor()
  }
  return (
    <Modal title={t.tasks.logTimeTitle} size="small" onClose={closeEditor} footer={<><Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button><Button variant="primary" onClick={save}>{t.common.save}</Button></>}>
      <p className="strong">{task.title}</p>
      <NumberField strict label={t.tasks.minutesSpent} value={minutes} min={1} max={480} step={5} onChange={setMinutes} />
      <DateField label={t.common.date} value={date} onChange={setDate} error={error} />
    </Modal>
  )
}
