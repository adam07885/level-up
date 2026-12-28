import { Check, SkipForward, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { allWorkouts } from '../../content/exercises'
import type { ChangeSet } from '../../domain/changes'
import { isOpenTask } from '../../domain/planner'
import { minutesBetween } from '../../domain/progress'
import { deleteOccurrence, editOccurrence, nextDateForWeekdays } from '../../domain/recurrence'
import { sleepFor } from '../../domain/timeline'
import { weekdayOf } from '../../shared/dates'
import { EVENT_KINDS, zDayOverride, zEvent, type CalendarEvent, type EventKind } from '../../shared/schema'
import { DateField, INVALID, NumberField, TimeField } from '../components/fields'
import { Button, Checkbox, Modal, Segmented, Select, TextArea, TextField, WeekdayPicker, useDirty } from '../components/ui'
import { eventTitle, subjectOptions } from '../features/labels'
import { useClashWarning } from '../features/useClashWarning'
import { useSessionActions } from '../features/useSessionActions'
import { useStore, type EditorState } from '../state/store'

type Errors = Partial<Record<'title' | 'date' | 'start' | 'end' | 'weekdays' | 'until' | 'commute', string>>

export function EventEditor({ state }: { state: Extract<EditorState, { type: 'event' }> }) {
  const { data, t, fmt, today, commit, closeEditor, newId, stamp, ask, confirm } = useStore()
  const warn = useClashWarning()
  const sessions = useSessionActions()
  const existing = data.events.find((e) => e.id === state.id)
  const occurrenceDate = state.occurrenceDate ?? existing?.date ?? today
  const isSeries = !!existing?.recurrence

  const [scope, setScope] = useState<'one' | 'all'>('one')
  const [draft, setDraft] = useState<CalendarEvent>(() => {
    if (existing) return isSeries ? { ...existing, date: occurrenceDate, recurrence: null } : existing
    const at = stamp()
    return {
      id: newId(), kind: 'activity', title: '', date: today, start: '17:00', end: '18:00', recurrence: null, exdates: [],
      subjectId: null, room: '', notes: '', commuteBeforeMin: 0, commuteAfterMin: 0, isSport: false, origin: 'manual',
      seriesId: null, originalDate: null, taskId: null, workoutId: null, planId: null, manuallyEdited: false,
      sessionStatus: null, demo: false, createdAt: at, updatedAt: at, ...state.defaults,
    }
  })
  const [errors, setErrors] = useState<Errors>({})
  const [minutes, setMinutes] = useState<number | null>(existing ? minutesBetween(existing.start, existing.end) : 30)
  const dirty = useDirty(draft)
  const set = (patch: Partial<CalendarEvent>) => setDraft((d) => ({ ...d, ...patch }))

  const changeScope = (next: 'one' | 'all') => {
    setScope(next)
    set(next === 'all'
      ? { date: existing!.date, recurrence: existing!.recurrence }
      : { date: occurrenceDate, recurrence: null })
  }

  const isSchool = draft.kind === 'course' || draft.kind === 'school'
  const isSession = draft.kind === 'study' || draft.kind === 'workout'

  const save = async () => {
    const found: Errors = {}
    if (!draft.title.trim() && !isSchool && !isSession && draft.kind !== 'break' && draft.kind !== 'meal') found.title = t.validation.required
    if (!draft.date || draft.date === INVALID) found.date = t.validation.date
    if (!draft.start || draft.start === INVALID) found.start = t.validation.time
    if (!draft.end || draft.end === INVALID) found.end = t.validation.time
    else if (!found.start && draft.end <= draft.start) found.end = t.validation.endAfterStart
    if (draft.recurrence) {
      if (!draft.recurrence.weekdays.length) found.weekdays = t.validation.weekday
      const until = draft.recurrence.until
      if (until === INVALID) found.until = t.validation.date
      else if (until && until < draft.date) found.until = t.validation.endDate
    }
    if (Number.isNaN(draft.commuteBeforeMin) || Number.isNaN(draft.commuteAfterMin)) found.commute = t.validation.range(0, 240)
    setErrors(found)
    if (Object.keys(found).length) return

    // A repeating entry starts on one of its own days.
    const date = draft.recurrence ? nextDateForWeekdays(draft.date, draft.recurrence.weekdays) : draft.date
    const sessionStatus = isSession ? (draft.sessionStatus ?? 'planned') : null
    const parsed = zEvent.safeParse({
      ...draft,
      date,
      title: draft.title.trim(),
      sessionStatus,
      isSport: draft.kind === 'workout' || (draft.kind === 'activity' && draft.isSport),
      taskId: draft.kind === 'study' ? draft.taskId : null,
      workoutId: draft.kind === 'workout' ? draft.workoutId : null,
      commuteBeforeMin: isSchool ? 0 : draft.commuteBeforeMin,
      commuteAfterMin: isSchool ? 0 : draft.commuteAfterMin,
      manuallyEdited: existing ? true : draft.manuallyEdited,
      updatedAt: stamp(),
    })
    if (!parsed.success) {
      setErrors({ title: t.validation.invalid })
      return
    }

    let changes: ChangeSet
    let checkId = parsed.data.id
    if (existing && isSeries && scope === 'one') {
      const { id, createdAt, updatedAt, exdates, seriesId, originalDate, recurrence, ...patch } = parsed.data
      const [series, single] = editOccurrence(existing, occurrenceDate, patch, newId(), stamp())
      changes = { put: { events: [series, single] } }
      checkId = single.id
    } else {
      changes = { put: { events: [parsed.data] } }
    }
    const moved = !existing || existing.start !== draft.start || existing.end !== draft.end || existing.date !== date ||
      JSON.stringify(existing.recurrence) !== JSON.stringify(parsed.data.recurrence)
    if (moved && !(await warn(changes, [checkId]))) return
    if (await commit(changes, { message: t.toasts.saved, undo: !!existing })) closeEditor()
  }

  const remove = async () => {
    if (!existing) return
    const name = eventTitle(t, data, existing)
    if (isSeries) {
      const answer = await ask({
        title: t.events.deleteTitle,
        body: `${t.events.deleteOneBody(name, fmt.date(occurrenceDate, 'long'))} ${t.events.deleteSeriesBody(name)}`,
        actions: [
          { id: 'one', label: t.events.scopeOne, variant: 'secondary' },
          { id: 'all', label: t.events.scopeAll, variant: 'danger' },
        ],
      })
      if (!answer) return
      const detached = data.events.filter((e) => e.seriesId === existing.id).map((e) => e.id)
      const changes: ChangeSet = answer === 'one'
        ? { put: { events: [deleteOccurrence(existing, occurrenceDate, stamp())] } }
        : { remove: { events: [existing.id, ...detached] } }
      if (await commit(changes, { message: t.toasts.deleted, undo: true })) closeEditor()
      return
    }
    if (!(await confirm(t.events.deleteTitle, t.events.deleteBody(name), t.common.delete))) return
    if (await commit({ remove: { events: [existing.id] } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }

  const showSubject = isSchool || draft.kind === 'study'
  const showRoom = isSchool || draft.kind === 'event' || draft.kind === 'activity'
  const showCommute = !isSchool && draft.kind !== 'break' && draft.kind !== 'meal' && draft.kind !== 'study'
  const trackable = existing && !existing.recurrence && (existing.kind === 'study' || existing.kind === 'workout')

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.events.editTitle : t.events.newTitle}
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
      {isSeries && (
        <div className="scope-box">
          <Segmented legend={t.events.scope} value={scope} onChange={changeScope} options={[{ value: 'one', label: t.events.scopeOne }, { value: 'all', label: t.events.scopeAll }]} />
          {scope === 'one' && <p className="muted">{fmt.date(occurrenceDate, 'full')}</p>}
        </div>
      )}
      {trackable && (
        <fieldset className="group session-box">
          <legend>{t.events.session}: {t.events[existing.sessionStatus === 'done' ? 'statusDone' : existing.sessionStatus === 'skipped' ? 'statusSkipped' : 'statusPlanned']}</legend>
          <div className="inline-add">
            {existing.kind === 'study' && existing.sessionStatus !== 'done' && (
              <NumberField label={t.events.minutesDone} value={minutes} min={1} max={480} step={5} onChange={setMinutes} />
            )}
            {existing.sessionStatus !== 'done' && (existing.kind === 'study'
              ? <Button icon={Check} onClick={async () => { if (await sessions.markStudyDone(existing, minutes ?? undefined)) closeEditor() }}>{t.events.markDone}</Button>
              : <Button icon={Check} onClick={() => sessions.logWorkout(existing)}>{t.events.logWorkout}</Button>)}
            {existing.sessionStatus === 'planned' && <Button icon={SkipForward} onClick={async () => { if (await sessions.skip(existing)) closeEditor() }}>{t.events.markSkipped}</Button>}
            {existing.sessionStatus !== 'planned' && <Button onClick={async () => { if (await sessions.reset(existing)) closeEditor() }}>{t.events.markPlanned}</Button>}
          </div>
          {existing.origin === 'generator' && !existing.manuallyEdited && <p className="field-hint">{t.events.generatedNote}</p>}
        </fieldset>
      )}
      <div className="form-grid">
        <Select label={t.events.kind} value={draft.kind} onChange={(kind: EventKind) => set({ kind })} options={EVENT_KINDS.map((value) => ({ value, label: t.kinds[value] }))} />
        <TextField label={t.common.title} value={draft.title} onChange={(title) => set({ title })} error={errors.title} hint={draft.kind === 'school' ? t.events.titleSchoolHelp : undefined} autoFocus />
        <DateField label={draft.recurrence ? t.events.seriesStart : t.common.date} value={draft.date} onChange={(date) => set({ date })} error={errors.date} />
        <div className="pair">
          <TimeField label={t.common.start} value={draft.start} onChange={(start) => set({ start })} error={errors.start} />
          <TimeField label={t.common.end} value={draft.end} onChange={(end) => set({ end })} error={errors.end} />
        </div>

        {(!isSeries || scope === 'all') && !trackable && (
          <Select
            className="span-2"
            label={t.events.repeat}
            value={draft.recurrence ? 'weekly' : 'none'}
            onChange={(v) => set({ recurrence: v === 'none' ? null : { weekdays: draft.date && draft.date !== INVALID ? [weekdayOf(draft.date)] : [1], intervalWeeks: 1, until: null } })}
            options={[{ value: 'none', label: t.events.repeatNone }, { value: 'weekly', label: t.events.repeatWeekly }]}
          />
        )}
        {draft.recurrence && (
          <>
            <div className="span-2">
              <WeekdayPicker legend={t.events.weekdays} value={draft.recurrence.weekdays} onChange={(weekdays) => set({ recurrence: { ...draft.recurrence!, weekdays } })} error={errors.weekdays} />
            </div>
            <Select label={t.events.interval} value={String(draft.recurrence.intervalWeeks)} onChange={(v) => set({ recurrence: { ...draft.recurrence!, intervalWeeks: Number(v) } })} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: t.events.everyWeeks(n) }))} />
            <DateField label={`${t.events.until} (${t.common.optional})`} value={draft.recurrence.until ?? ''} onChange={(v) => set({ recurrence: { ...draft.recurrence!, until: v || null } })} error={errors.until} clearable />
          </>
        )}

        {draft.kind === 'study' && (
          <Select
            label={t.events.linkedTask}
            value={draft.taskId ?? ''}
            onChange={(v) => {
              const linked = data.tasks.find((x) => x.id === v)
              set({ taskId: v || null, title: linked && !draft.title ? linked.title : draft.title, subjectId: linked?.subjectId ?? draft.subjectId })
            }}
            options={[{ value: '', label: t.common.none }, ...data.tasks.filter((x) => isOpenTask(x) || x.id === draft.taskId).map((x) => ({ value: x.id, label: x.title }))]}
          />
        )}
        {draft.kind === 'workout' && (
          <Select label={t.events.workoutTemplate} value={draft.workoutId ?? ''} onChange={(v) => set({ workoutId: v || null })} options={[{ value: '', label: t.common.none }, ...allWorkouts(data.workouts, data.settings.language).map((w) => ({ value: w.id, label: w.name }))]} />
        )}
        {showSubject && <Select label={t.common.subject} value={draft.subjectId ?? ''} onChange={(v) => set({ subjectId: v || null })} options={subjectOptions(t, data)} />}
        {showRoom && <TextField label={`${t.events.room} (${t.common.optional})`} value={draft.room} onChange={(room) => set({ room })} maxLength={80} />}
        {showCommute && (
          <div className="pair span-2">
            <NumberField strict label={t.events.commuteBefore} value={draft.commuteBeforeMin} min={0} max={240} step={5} onChange={(v) => set({ commuteBeforeMin: v ?? 0 })} />
            <NumberField strict label={t.events.commuteAfter} value={draft.commuteAfterMin} min={0} max={240} step={5} onChange={(v) => set({ commuteAfterMin: v ?? 0 })} error={errors.commute} />
          </div>
        )}
        {isSchool && <p className="field-hint span-2">{t.events.schoolCommute}</p>}
        {draft.kind === 'activity' && (
          <div className="span-2"><Checkbox checked={draft.isSport} onChange={(isSport) => set({ isSport })} label={t.events.isSport} /></div>
        )}
        <TextArea className="span-2" label={`${t.common.notes} (${t.common.optional})`} value={draft.notes} onChange={(notes) => set({ notes })} rows={2} />
      </div>
    </Modal>
  )
}

export function DayOverrideDialog({ date }: { date: string }) {
  const { data, t, fmt, commit, closeEditor } = useStore()
  const existing = data.dayOverrides.find((o) => o.id === date)
  const usual = sleepFor(data, date)
  const [wake, setWake] = useState(usual.wake)
  const [bed, setBed] = useState(usual.bed)
  const [noStudy, setNoStudy] = useState(existing?.noStudy ?? false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const base = data.settings.week[String(weekdayOf(date)) as keyof typeof data.settings.week]
    const parsed = zDayOverride.safeParse({ id: date, wake: wake === base.wake ? null : wake, bed: bed === base.bed ? null : bed, noStudy, demo: false })
    if (!parsed.success) return setError(t.validation.time)
    const empty = !parsed.data.wake && !parsed.data.bed && !parsed.data.noStudy
    const changes: ChangeSet = empty ? { remove: { dayOverrides: [date] } } : { put: { dayOverrides: [parsed.data] } }
    if (await commit(changes, { message: t.toasts.saved, undo: true })) closeEditor()
  }
  const reset = async () => {
    if (await commit({ remove: { dayOverrides: [date] } }, { message: t.toasts.saved, undo: true })) closeEditor()
  }

  return (
    <Modal
      title={t.planning.overrideTitle(fmt.date(date, 'long'))}
      size="small"
      onClose={closeEditor}
      footer={
        <>
          {existing && <Button variant="ghost" className="foot-start" onClick={reset}>{t.planning.overrideReset}</Button>}
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={save}>{t.common.save}</Button>
        </>
      }
    >
      <p className="muted">{t.planning.overrideHelp}</p>
      <div className="pair">
        <TimeField label={t.planning.overrideWake} value={wake} onChange={setWake} error={error} />
        <TimeField label={t.planning.overrideBed} value={bed} onChange={setBed} />
      </div>
      <Checkbox checked={noStudy} onChange={setNoStudy} label={t.planning.overrideNoStudy} />
    </Modal>
  )
}
