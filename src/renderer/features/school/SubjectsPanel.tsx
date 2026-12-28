import { Plus, Shapes, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { zSubject, type Subject } from '../../../shared/schema'
import { Button, EmptyState, IconButton, TextField } from '../../components/ui'
import { useStore } from '../../state/store'

export const SUBJECT_COLORS = ['#3b82f6', '#a855f7', '#f59e0b', '#10b981', '#ef4444', '#ec4899', '#06b6d4', '#84cc16']

function ColorPicker({ value, onChange, name, legend }: { value: string; onChange(v: string): void; name: string; legend: string }) {
  return (
    <fieldset className="color-picker">
      <legend>{legend}</legend>
      <div>
        {SUBJECT_COLORS.map((color, i) => (
          <label key={color} className={value === color ? 'is-selected' : ''}>
            <input type="radio" name={name} checked={value === color} aria-label={`${legend} ${i + 1}`} onChange={() => onChange(color)} />
            <span style={{ background: color }} aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Renames when the field is left, so typing is never interrupted by a save. */
function RenameField({ label, value, onRename }: { label: string; value: string; onRename(value: string): void }) {
  const [text, setText] = useState(value)
  const settle = () => {
    if (!text.trim()) setText(value)
    else if (text.trim() !== value) onRename(text.trim())
  }
  return (
    <div onBlur={settle} onKeyDown={(e) => e.key === 'Enter' && settle()}>
      <TextField label={label} value={text} onChange={setText} maxLength={60} />
    </div>
  )
}

export function SubjectsPanel() {
  const { data, t, commit, confirm, newId } = useStore()
  const [name, setName] = useState('')
  const [color, setColor] = useState(SUBJECT_COLORS[0]!)

  const add = async () => {
    const parsed = zSubject.safeParse({ id: newId(), name, color })
    if (parsed.success && (await commit({ put: { subjects: [parsed.data] } }, { message: t.toasts.saved }))) {
      setName('')
      setColor(SUBJECT_COLORS[(data.subjects.length + 1) % SUBJECT_COLORS.length]!)
    }
  }
  const update = (subject: Subject, patch: Partial<Subject>) => {
    const parsed = zSubject.safeParse({ ...subject, ...patch })
    if (parsed.success) void commit({ put: { subjects: [parsed.data] } })
  }
  const remove = async (subject: Subject) => {
    if (!(await confirm(t.school.deleteSubjectTitle, t.school.deleteSubjectBody(subject.name), t.common.delete))) return
    const unlink = <T extends { subjectId: string | null }>(rows: T[]) => rows.filter((r) => r.subjectId === subject.id).map((r) => ({ ...r, subjectId: null }))
    await commit(
      { remove: { subjects: [subject.id] }, put: { events: unlink(data.events), tasks: unlink(data.tasks), exams: unlink(data.exams), studyLogs: unlink(data.studyLogs) } },
      { message: t.toasts.deleted, undo: true },
    )
  }

  return (
    <div className="stack">
      {data.subjects.length === 0 && <EmptyState icon={Shapes} text={t.school.subjectsEmpty} />}
      <ul className="plain-list rows">
        {data.subjects.map((subject) => (
          <li key={subject.id} className="subject-row">
            <RenameField key={subject.name} label={t.school.subjectName} value={subject.name} onRename={(value) => update(subject, { name: value })} />
            <ColorPicker name={`color-${subject.id}`} legend={t.school.color} value={subject.color} onChange={(c) => update(subject, { color: c })} />
            <IconButton icon={Trash2} label={`${t.common.delete} — ${subject.name}`} onClick={() => void remove(subject)} />
          </li>
        ))}
      </ul>
      <form className="subject-row" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <TextField label={t.school.subjectName} value={name} onChange={setName} maxLength={60} />
        <ColorPicker name="color-new" legend={t.school.color} value={color} onChange={setColor} />
        <Button type="submit" icon={Plus} disabled={!name.trim()}>{t.school.addSubject}</Button>
      </form>
    </div>
  )
}
