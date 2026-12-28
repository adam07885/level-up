import { CalendarPlus, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { proposeRevisions, revisionTasks } from '../../domain/exams'
import { zExam, type Exam } from '../../shared/schema'
import { DateField, INVALID, TimeField } from '../components/fields'
import { Button, Checkbox, IconButton, Modal, Select, TextArea, TextField, useDirty } from '../components/ui'
import { subjectOptions } from '../features/labels'
import { useStore } from '../state/store'

export function ExamEditor({ id }: { id?: string }) {
  const { data, t, today, commit, closeEditor, openEditor, newId, stamp, confirm } = useStore()
  const existing = data.exams.find((e) => e.id === id)
  const [draft, setDraft] = useState<Exam>(() => existing ?? {
    id: newId(), title: '', subjectId: null, date: '', time: null, notes: '', topics: [], demo: false, createdAt: stamp(), updatedAt: stamp(),
  })
  const [topic, setTopic] = useState('')
  const [errors, setErrors] = useState<{ title?: string; date?: string; time?: string }>({})
  const dirty = useDirty(draft)
  const set = (patch: Partial<Exam>) => setDraft((d) => ({ ...d, ...patch }))

  const addTopic = () => {
    if (!topic.trim()) return
    set({ topics: [...draft.topics, { id: newId(), title: topic.trim(), reviewed: false }] })
    setTopic('')
  }

  const save = async (then?: 'revision') => {
    const found: typeof errors = {}
    if (!draft.title.trim()) found.title = t.validation.required
    if (!draft.date || draft.date === INVALID) found.date = t.validation.date
    if (draft.time === INVALID) found.time = t.validation.time
    setErrors(found)
    if (Object.keys(found).length) return
    const pending = topic.trim() ? [{ id: newId(), title: topic.trim(), reviewed: false }] : []
    const parsed = zExam.safeParse({ ...draft, topics: [...draft.topics, ...pending], updatedAt: stamp() })
    if (!parsed.success) return setErrors({ title: t.validation.invalid })
    if (!(await commit({ put: { exams: [parsed.data] } }, { message: t.toasts.saved }))) return
    if (then === 'revision') openEditor({ type: 'revision', id: parsed.data.id })
    else closeEditor()
  }

  const remove = async () => {
    if (!(await confirm(t.school.deleteExamTitle, t.school.deleteExamBody(draft.title), t.common.delete))) return
    if (await commit({ remove: { exams: [draft.id] } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.school.editExam : t.school.addExam}
      onClose={closeEditor}
      footer={
        <>
          {existing && <Button variant="ghost" className="foot-start danger-text" icon={Trash2} onClick={remove}>{t.common.delete}</Button>}
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button icon={CalendarPlus} disabled={!!draft.date && draft.date <= today} onClick={() => save('revision')}>{t.school.propose}</Button>
          <Button variant="primary" onClick={() => save()}>{t.common.save}</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField className="span-2" label={t.school.examName} value={draft.title} onChange={(title) => set({ title })} error={errors.title} autoFocus />
        <Select label={t.common.subject} value={draft.subjectId ?? ''} onChange={(v) => set({ subjectId: v || null })} options={subjectOptions(t, data)} />
        <span />
        <DateField label={t.school.examDate} value={draft.date} onChange={(date) => set({ date })} error={errors.date} />
        <TimeField label={`${t.school.examTime} (${t.common.optional})`} value={draft.time ?? ''} onChange={(v) => set({ time: v || null })} error={errors.time} />
        <fieldset className="span-2 group">
          <legend>{t.school.topics}</legend>
          <ul className="plain-list">
            {draft.topics.map((item) => (
              <li key={item.id} className="step-row">
                <Checkbox checked={item.reviewed} label={`${item.title}${item.reviewed ? ` (${t.school.reviewed.toLowerCase()})` : ''}`} onChange={(reviewed) => set({ topics: draft.topics.map((x) => (x.id === item.id ? { ...x, reviewed } : x)) })} />
                <IconButton icon={Trash2} label={`${t.common.remove} — ${item.title}`} onClick={() => set({ topics: draft.topics.filter((x) => x.id !== item.id) })} />
              </li>
            ))}
          </ul>
          <div className="inline-add" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTopic() } }}>
            <TextField label={t.school.topicName} value={topic} onChange={setTopic} />
            <Button icon={Plus} onClick={addTopic} disabled={!topic.trim()}>{t.school.addTopic}</Button>
          </div>
        </fieldset>
        <TextArea className="span-2" label={`${t.common.notes} (${t.common.optional})`} value={draft.notes} onChange={(notes) => set({ notes })} rows={2} />
      </div>
      <p className="muted">{t.school.noGrades}</p>
    </Modal>
  )
}

export function RevisionDialog({ id }: { id: string }) {
  const { data, t, fmt, today, commit, closeEditor, stamp } = useStore()
  const exam = data.exams.find((e) => e.id === id)
  if (!exam) return null
  const tasks = revisionTasks(data, exam, proposeRevisions(exam, today), {
    minutes: data.settings.study.sessionMin,
    titleFor: (topic) => t.school.revisionTitle(topic ?? t.school.generalRevision, exam.title),
    stamp: stamp(),
  })
  const create = async () => {
    if (await commit({ put: { tasks } }, { message: t.school.createdRevisions(tasks.length), undo: true })) closeEditor()
  }
  return (
    <Modal
      title={t.school.proposalTitle}
      onClose={closeEditor}
      footer={
        <>
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          {tasks.length > 0 && <Button variant="primary" onClick={create}>{t.school.createRevisions(tasks.length)}</Button>}
        </>
      }
    >
      {tasks.length === 0 ? <p>{t.school.nothingToPropose}</p> : (
        <>
          <p className="muted">{t.school.proposalHelp}</p>
          <ol className="plain-list rows">
            {tasks.map((task) => (
              <li key={task.id}>
                <span className="row-date">{fmt.date(task.preferredDate!, 'medium')}</span>
                <span>{task.title}</span>
                <span className="muted">{fmt.duration(task.estimatedMin!)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  )
}
