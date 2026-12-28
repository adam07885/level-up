import { Copy, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { setUsualDay, usualDayBlocks, type DayBlock, type DayBlockKind } from '../../../domain/usualWeek'
import { duplicateUsualDay } from '../../../domain/weekCopy'
import type { DaySetup } from '../../../shared/schema'
import { INVALID, NumberField, TimeField } from '../../components/fields'
import { Button, Segmented, Select, Tabs, TextField, WeekdayPicker } from '../../components/ui'
import { useStore } from '../../state/store'
import { subjectOptions } from '../labels'

type Mode = 'none' | 'block' | 'courses'
type Draft = DayBlock & { draftKey: string }

const isLesson = (b: DayBlock) => b.kind === 'course' || b.kind === 'school'

/** One saved or new block. Saved blocks save themselves once their times are valid. */
function BlockRow({ block, onSave, onRemove, isNew, simple }: {
  block: DayBlock; onSave(block: DayBlock): void; onRemove(): void; isNew: boolean; simple?: boolean
}) {
  const { data, t } = useStore()
  const [value, setValue] = useState(block)
  const [error, setError] = useState<string | null>(null)
  const savedBlock = JSON.stringify(block)
  // The row stays mounted across saves, so the keyboard cursor is never lost.
  useEffect(() => setValue(block), [savedBlock])
  const dirty = JSON.stringify(value) !== savedBlock || isNew
  const course = value.kind === 'course'

  const apply = (patch: Partial<DayBlock>, autoSave: boolean) => {
    const next = { ...value, ...patch }
    setValue(next)
    const complete = next.start && next.end && next.start !== INVALID && next.end !== INVALID
    if (complete && next.end <= next.start) return setError(t.validation.endAfterStart)
    setError(null)
    if (autoSave && complete && !isNew) onSave(next)
  }
  const save = () => {
    if (!value.start || !value.end || value.start === INVALID || value.end === INVALID) return setError(t.validation.time)
    if (value.end <= value.start) return setError(t.validation.endAfterStart)
    onSave(value)
  }

  return (
    <div className={`block-row${course ? ' is-course' : ''}`}>
      {course && <TextField label={t.school.lessonName} value={value.title} onChange={(title) => setValue({ ...value, title })} />}
      {!simple && !course && <span className="block-kind">{t.kinds[value.kind]}</span>}
      <TimeField label={simple ? t.school.schoolStart : t.common.start} value={value.start} onChange={(start) => apply({ start }, true)} />
      <TimeField label={simple ? t.school.schoolEnd : t.common.end} value={value.end} onChange={(end) => apply({ end }, true)} />
      {course && (
        <>
          <Select label={t.common.subject} value={value.subjectId ?? ''} onChange={(v) => apply({ subjectId: v || null }, true)} options={subjectOptions(t, data)} />
          <TextField label={t.events.room} value={value.room} onChange={(room) => setValue({ ...value, room })} maxLength={80} />
        </>
      )}
      {(course || simple) && (
        <Select label={t.school.rhythm} value={value.intervalWeeks > 1 ? '2' : '1'} onChange={(v) => apply({ intervalWeeks: Number(v) }, true)} options={[{ value: '1', label: t.school.everyWeek }, { value: '2', label: t.school.everyOtherWeek }]} />
      )}
      <div className="block-row-actions">
        {dirty && <Button small variant="primary" onClick={save}>{t.school.saveBlock}</Button>}
        <Button small variant="ghost" icon={Trash2} onClick={onRemove}>{t.school.removeBlock}</Button>
      </div>
      {dirty && !error && <p className="field-hint">{t.school.unsaved}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

export function UsualWeekEditor() {
  const { data, getData, t, fmt, today, commit, confirm, newId, stamp } = useStore()
  const order = data.settings.weekStartsOn === 7 ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7]
  const [day, setDay] = useState(1)
  const [drafts, setDrafts] = useState<Record<number, Draft[]>>({})
  const [modes, setModes] = useState<Record<number, Mode>>({})
  const [targets, setTargets] = useState<number[]>([])

  const key = String(day) as keyof typeof data.settings.week
  const setup = data.settings.week[key]
  const saved = usualDayBlocks(data, day, today)
  const pending = drafts[day] ?? []
  const lessons = saved.filter(isLesson)
  const mode: Mode = modes[day] ?? (lessons.some((b) => b.kind === 'school') ? 'block' : lessons.length ? 'courses' : 'none')

  const context = () => ({ newId, stamp: stamp(), today })
  const writeBlocks = (weekday: number, blocks: DayBlock[]) => commit(setUsualDay(getData(), weekday, blocks, context()))
  const saveBlock = async (block: DayBlock, draftKey?: string) => {
    const current = usualDayBlocks(getData(), day, today)
    const next = block.id ? current.map((b) => (b.id === block.id ? block : b)) : [...current, block]
    if ((await writeBlocks(day, next)) && draftKey) removeDraft(draftKey)
  }
  const removeDraft = (draftKey: string) => setDrafts((d) => ({ ...d, [day]: (d[day] ?? []).filter((x) => x.draftKey !== draftKey) }))
  const addDraft = (kind: DayBlockKind, start = '', end = '') =>
    setDrafts((d) => ({ ...d, [day]: [...(d[day] ?? []), { draftKey: newId(), id: null, kind, title: '', start, end, subjectId: null, room: '', intervalWeeks: 1 }] }))

  const saveSetup = (patch: Partial<DaySetup>) => {
    const next = { ...setup, ...patch }
    if (Object.values(next).includes(INVALID) || !next.wake || !next.bed) return
    void commit({ settings: { ...data.settings, week: { ...data.settings.week, [key]: next } } })
  }

  const changeMode = async (next: Mode) => {
    const incompatible = lessons.filter((b) => next === 'none' || b.kind !== (next === 'block' ? 'school' : 'course'))
    if (incompatible.length) {
      if (!(await confirm(t.school.switchTitle, t.school.switchBody, t.common.confirm))) return
      await writeBlocks(day, saved.filter((b) => !incompatible.some((x) => x.id === b.id)))
    }
    setModes((m) => ({ ...m, [day]: next }))
    setDrafts((d) => ({ ...d, [day]: (d[day] ?? []).filter((x) => !isLesson(x)) }))
  }

  const duplicate = async () => {
    const names = targets.map((d) => fmt.weekday(d)).join(', ')
    if (!(await confirm(t.school.duplicateDay, `${t.school.duplicateHelp} (${names})`, t.school.duplicateApply, 'primary'))) return
    if (await commit(duplicateUsualDay(getData(), day, targets, context()), { message: t.school.duplicated, undo: true })) {
      setTargets([])
      setModes({})
    }
  }

  const rows = (filter: (b: DayBlock) => boolean, simple?: boolean) => [
    ...saved.filter(filter).map((block) => (
      <BlockRow key={block.id} block={block} isNew={false} simple={simple && block.kind === 'school'} onSave={saveBlock}
        onRemove={() => void commit(setUsualDay(getData(), day, usualDayBlocks(getData(), day, today).filter((b) => b.id !== block.id), context()), { message: t.toasts.deleted, undo: true })} />
    )),
    ...pending.filter(filter).map((block) => (
      <BlockRow key={block.draftKey} block={block} isNew simple={simple && block.kind === 'school'} onSave={(b) => saveBlock({ ...b }, block.draftKey)} onRemove={() => removeDraft(block.draftKey)} />
    )),
  ]

  const hasSchoolBlock = [...saved, ...pending].some((b) => b.kind === 'school')

  return (
    <div className="usual-week">
      <p className="muted">{t.school.weekHelp}</p>
      <Tabs label={t.school.tabWeek} value={String(day)} onChange={(v) => { setDay(Number(v)); setTargets([]) }} tabs={order.map((d) => ({ value: String(d), label: fmt.weekday(d) }))} />
      <div role="tabpanel" aria-label={fmt.weekday(day)} className="stack">
        <div className="field-row">
          <TimeField key={`wake-${day}`} label={t.school.wake} value={setup.wake} onChange={(wake) => saveSetup({ wake })} />
          <TimeField key={`bed-${day}`} label={t.school.bed} value={setup.bed} onChange={(bed) => saveSetup({ bed })} />
        </div>
        <Segmented legend={t.school.mode} value={mode} onChange={changeMode} options={[{ value: 'none', label: t.school.modeNone }, { value: 'block', label: t.school.modeBlock }, { value: 'courses', label: t.school.modeCourses }]} />
        {mode === 'block' && (
          <div className="stack">
            {rows((b) => b.kind === 'school', true)}
            {!hasSchoolBlock && <div><Button icon={Plus} onClick={() => addDraft('school', '08:00', '16:30')}>{t.school.modeBlock}</Button></div>}
          </div>
        )}
        {mode === 'courses' && (
          <fieldset className="group">
            <legend>{t.school.lessons}</legend>
            {rows((b) => b.kind === 'course')}
            <Button icon={Plus} onClick={() => addDraft('course')}>{t.school.addLesson}</Button>
          </fieldset>
        )}
        {mode !== 'none' && (
          <div className="field-row">
            <NumberField key={`to-${day}`} label={t.school.commuteTo} value={setup.commuteToMin} min={0} max={240} step={5} onChange={(v) => saveSetup({ commuteToMin: v ?? 0 })} />
            <NumberField key={`from-${day}`} label={t.school.commuteFrom} value={setup.commuteFromMin} min={0} max={240} step={5} onChange={(v) => saveSetup({ commuteFromMin: v ?? 0 })} />
          </div>
        )}
        <fieldset className="group">
          <legend>{t.school.pauses}</legend>
          {rows((b) => b.kind === 'break' || b.kind === 'meal')}
          <div className="chip-row">
            <Button small icon={Plus} onClick={() => addDraft('break')}>{t.school.addBreak}</Button>
            <Button small icon={Plus} onClick={() => addDraft('meal')}>{t.school.addMeal}</Button>
          </div>
        </fieldset>
        <details className="duplicate-box">
          <summary><Copy aria-hidden="true" size={15} /> {t.school.duplicateDay}</summary>
          <p className="muted">{t.school.duplicateHelp}</p>
          <WeekdayPicker legend={t.school.duplicateApply} value={targets} onChange={setTargets} disabledDays={[day]} />
          <Button onClick={duplicate} disabled={!targets.length}>{t.school.duplicateApply}</Button>
        </details>
      </div>
    </div>
  )
}
