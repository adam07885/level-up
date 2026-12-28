/** Habits and notes. */
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { HABIT_CATEGORIES, NOTE_TYPES, zHabit, zNote, type Habit, type Note } from '../../shared/schema'
import { DateField, INVALID, NumberField, TimeField } from '../components/fields'
import { Button, Checkbox, Modal, Segmented, Select, TextArea, TextField, WeekdayPicker, useDirty } from '../components/ui'
import { useStore, type EditorState } from '../state/store'

export function HabitEditor({ state }: { state: Extract<EditorState, { type: 'habit' }> }) {
  const { data, t, today, commit, closeEditor, newId, stamp, confirm } = useStore()
  const existing = data.habits.find((h) => h.id === state.id)
  const [draft, setDraft] = useState<Habit>(() => existing ?? {
    id: newId(), title: '', description: '', category: 'routine', frequency: 'daily', days: [1, 2, 3, 4, 5], timesPerWeek: 3,
    reminderTime: null, active: true, showInCalendar: true, startDate: today, demo: false, createdAt: stamp(), updatedAt: stamp(), ...state.defaults,
  })
  const [errors, setErrors] = useState<{ title?: string; days?: string; time?: string; date?: string; times?: string }>({})
  const dirty = useDirty(draft)
  const set = (patch: Partial<Habit>) => setDraft((d) => ({ ...d, ...patch }))

  const save = async () => {
    const found: typeof errors = {}
    if (!draft.title.trim()) found.title = t.validation.required
    if (draft.frequency === 'days' && !draft.days.length) found.days = t.validation.weekday
    if (draft.reminderTime === INVALID) found.time = t.validation.time
    if (!draft.startDate || draft.startDate === INVALID) found.date = t.validation.date
    if (Number.isNaN(draft.timesPerWeek)) found.times = t.validation.range(1, 7)
    setErrors(found)
    if (Object.keys(found).length) return
    const parsed = zHabit.safeParse({ ...draft, updatedAt: stamp() })
    if (!parsed.success) return setErrors({ title: t.validation.invalid })
    if (await commit({ put: { habits: [parsed.data] } }, { message: t.toasts.saved })) closeEditor()
  }

  const remove = async () => {
    if (!(await confirm(t.habits.deleteTitle, t.habits.deleteBody(draft.title), t.common.delete))) return
    const logs = data.habitLogs.filter((l) => l.habitId === draft.id).map((l) => l.id)
    if (await commit({ remove: { habits: [draft.id], habitLogs: logs } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.habits.edit : t.habits.add}
      onClose={closeEditor}
      footer={
        <>
          {existing && <Button variant="ghost" className="foot-start danger-text" icon={Trash2} onClick={remove}>{t.common.delete}</Button>}
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={save}>{t.common.save}</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField className="span-2" label={t.habits.name} value={draft.title} onChange={(title) => set({ title })} error={errors.title} autoFocus />
        <TextArea className="span-2" label={`${t.common.description} (${t.common.optional})`} value={draft.description} onChange={(description) => set({ description: description.slice(0, 1000) })} rows={2} />
        <Select label={t.habits.category} value={draft.category} onChange={(category) => set({ category })} options={HABIT_CATEGORIES.map((value) => ({ value, label: t.habits.categories[value] }))} />
        <DateField label={t.habits.startDate} value={draft.startDate} onChange={(startDate) => set({ startDate })} error={errors.date} />
        <div className="span-2">
          <Segmented legend={t.habits.frequency} value={draft.frequency} onChange={(frequency) => set({ frequency })} options={[
            { value: 'daily', label: t.habits.daily }, { value: 'days', label: t.habits.specificDays }, { value: 'weekly', label: t.habits.weekly },
          ]} />
        </div>
        {draft.frequency === 'days' && <div className="span-2"><WeekdayPicker legend={t.habits.days} value={draft.days} onChange={(days) => set({ days })} error={errors.days} /></div>}
        {draft.frequency === 'weekly' && <NumberField strict label={t.habits.timesPerWeek} value={draft.timesPerWeek} min={1} max={7} onChange={(v) => set({ timesPerWeek: v ?? 1 })} error={errors.times} />}
        <TimeField label={`${t.habits.reminderTime} (${t.common.optional})`} value={draft.reminderTime ?? ''} onChange={(v) => set({ reminderTime: v || null })} error={errors.time} />
        <div className="span-2"><Checkbox checked={draft.showInCalendar} onChange={(showInCalendar) => set({ showInCalendar })} label={t.habits.showInCalendar} /></div>
      </div>
    </Modal>
  )
}

export function NoteEditor({ state }: { state: Extract<EditorState, { type: 'note' }> }) {
  const { data, t, today, commit, closeEditor, newId, stamp, confirm } = useStore()
  const existing = data.notes.find((n) => n.id === state.id)
  const [draft, setDraft] = useState<Note>(() => existing ?? {
    id: newId(), type: 'quick', title: '', body: '', pinned: false, goalDone: false, date: today, demo: false, createdAt: stamp(), updatedAt: stamp(), ...state.defaults,
  })
  const [error, setError] = useState<string | null>(null)
  const dirty = useDirty(draft)
  const set = (patch: Partial<Note>) => setDraft((d) => ({ ...d, ...patch }))

  // A template only adds a prompt to the text: nothing the user wrote is replaced.
  const useTemplate = (template: string) => {
    const body = draft.body.trim() ? `${draft.body.replace(/\s+$/, '')}\n\n${template}\n` : `${template}\n`
    set({ body, title: draft.title || template })
  }

  const save = async () => {
    if (!draft.title.trim() && !draft.body.trim()) return setError(t.notes.needContent)
    const parsed = zNote.safeParse({ ...draft, title: draft.title.trim(), updatedAt: stamp() })
    if (!parsed.success) return setError(t.validation.invalid)
    if (await commit({ put: { notes: [parsed.data] } }, { message: t.toasts.saved })) closeEditor()
  }

  const remove = async () => {
    if (!(await confirm(t.notes.deleteTitle, t.notes.deleteBody, t.common.delete))) return
    if (await commit({ remove: { notes: [draft.id] } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.notes.edit : t.notes.add}
      size="large"
      onClose={closeEditor}
      footer={
        <>
          {existing && <Button variant="ghost" className="foot-start danger-text" icon={Trash2} onClick={remove}>{t.common.delete}</Button>}
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={save}>{t.common.save}</Button>
        </>
      }
    >
      <div className="form-grid">
        <Select label={t.notes.type} value={draft.type} onChange={(type) => set({ type })} options={NOTE_TYPES.map((value) => ({ value, label: t.notes.types[value] }))} />
        <TextField label={`${t.notes.heading} (${t.common.optional})`} value={draft.title} onChange={(title) => set({ title })} autoFocus />
        <fieldset className="span-2 group">
          <legend>{t.notes.templates}</legend>
          <div className="chip-row">
            {t.notes.templateList.map((template) => <Button key={template} small onClick={() => useTemplate(template)}>{template}</Button>)}
          </div>
        </fieldset>
        <TextArea className="span-2" label={t.notes.body} hint={t.notes.bodyHint} value={draft.body} onChange={(body) => set({ body })} rows={10} error={error} />
        <Checkbox checked={draft.pinned} onChange={(pinned) => set({ pinned })} label={t.notes.pin} />
        {draft.type === 'goal' && <Checkbox checked={draft.goalDone} onChange={(goalDone) => set({ goalDone })} label={t.notes.goalDone} />}
      </div>
    </Modal>
  )
}
