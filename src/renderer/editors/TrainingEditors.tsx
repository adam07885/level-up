import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { allExercises, allWorkouts } from '../../content/exercises'
import { zExercise, zWorkout, zWorkoutLog, type Exercise, type Workout, type WorkoutLog } from '../../shared/schema'
import { DateField, INVALID, NumberField } from '../components/fields'
import { Button, Checkbox, IconButton, Modal, Segmented, Select, TextArea, TextField, useDirty } from '../components/ui'
import { useStore, type EditorState } from '../state/store'

type LogItem = WorkoutLog['items'][number]

export function WorkoutLogEditor({ state }: { state: Extract<EditorState, { type: 'workoutLog' }> }) {
  const { data, t, today, commit, closeEditor, newId, stamp, confirm } = useStore()
  const language = data.settings.language
  const workouts = allWorkouts(data.workouts, language)
  const exercises = allExercises(data.exercises, language)
  const existing = data.workoutLogs.find((l) => l.id === state.id)

  const itemsFor = (workoutId: string | null): LogItem[] =>
    workouts.find((w) => w.id === workoutId)?.items.map((i) => ({
      exerciseId: i.exerciseId, name: exercises.find((e) => e.id === i.exerciseId)?.name ?? i.exerciseId, sets: null, reps: null, seconds: null,
    })) ?? []

  const [draft, setDraft] = useState<WorkoutLog>(() => {
    if (existing) return existing
    const workout = workouts.find((w) => w.id === state.workoutId)
    return {
      id: newId(), date: today, workoutId: workout?.id ?? null, name: workout?.name ?? t.training.freeSession, items: itemsFor(workout?.id ?? null),
      effort: null, energy: null, mood: null, notes: '', status: 'completed', durationMin: workout?.durationMin ?? null, eventId: null,
      demo: false, createdAt: stamp(), updatedAt: stamp(), ...state.defaults,
    }
  })
  const [errors, setErrors] = useState<{ date?: string; name?: string; items?: string }>({})
  const dirty = useDirty(draft)
  const set = (patch: Partial<WorkoutLog>) => setDraft((d) => ({ ...d, ...patch }))
  const setItem = (index: number, patch: Partial<LogItem>) => set({ items: draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) })
  const [addId, setAddId] = useState(exercises[0]!.id)

  const scale = (label: string, value: number | null, onChange: (v: number | null) => void, names: string[]) => (
    <Select
      label={label}
      value={value === null ? '' : String(value)}
      onChange={(v) => onChange(v ? Number(v) : null)}
      options={[{ value: '', label: t.training.notRecorded }, ...names.map((name, i) => ({ value: String(i + 1), label: `${i + 1} — ${name}` }))]}
    />
  )

  const save = async () => {
    const found: typeof errors = {}
    if (!draft.date || draft.date === INVALID || draft.date > today) found.date = t.validation.date
    if (!draft.name.trim()) found.name = t.validation.required
    setErrors(found)
    if (Object.keys(found).length) return
    const parsed = zWorkoutLog.safeParse({ ...draft, updatedAt: stamp() })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!
      return setErrors(issue.path[0] === 'items' ? { items: t.validation.range(1, 100) } : { name: t.validation.invalid })
    }
    const linked = data.events.find((e) => e.id === parsed.data.eventId && !e.recurrence)
    const events = linked ? [{ ...linked, sessionStatus: 'done' as const, updatedAt: stamp() }] : []
    if (await commit({ put: { workoutLogs: [parsed.data], events } }, { message: t.training.logged })) closeEditor()
  }

  const remove = async () => {
    if (!(await confirm(t.training.deleteLogTitle, t.training.deleteLogBody, t.common.delete))) return
    if (await commit({ remove: { workoutLogs: [draft.id] } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }

  return (
    <Modal
      dirty={dirty}
      title={existing ? t.training.editLog : t.training.logTitle}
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
        <DateField label={t.common.date} value={draft.date} onChange={(date) => set({ date })} error={errors.date} />
        <Select
          label={t.training.sessionName}
          value={draft.workoutId ?? ''}
          onChange={(v) => {
            const workout = workouts.find((w) => w.id === v)
            set({ workoutId: workout?.id ?? null, name: workout?.name ?? t.training.freeSession, items: itemsFor(workout?.id ?? null) })
          }}
          options={[{ value: '', label: t.training.freeSession }, ...workouts.map((w) => ({ value: w.id, label: w.name }))]}
        />
        <TextField className="span-2" label={t.training.workoutName} value={draft.name} onChange={(name) => set({ name })} error={errors.name} />
        <div className="span-2">
          <Segmented legend={t.training.outcome} value={draft.status} onChange={(status) => set({ status })} options={(['completed', 'modified', 'interrupted'] as const).map((value) => ({ value, label: t.training[value] }))} />
          <p className="field-hint">{t.training.outcomeHelp}</p>
          {draft.status === 'interrupted' && <p className="callout callout-warn" role="status">{t.training.painHint}</p>}
        </div>

        <fieldset className="span-2 group">
          <legend>{t.training.movements}</legend>
          {errors.items && <p className="field-error" role="alert">{errors.items}</p>}
          {draft.items.map((item, index) => (
            <div key={`${item.exerciseId}-${index}`} className="movement-row">
              <strong>{item.name}</strong>
              <NumberField allowEmpty label={t.training.setsDone} value={item.sets} min={1} max={10} onChange={(sets) => setItem(index, { sets })} />
              <NumberField allowEmpty label={t.training.repsDone} value={item.reps} min={1} max={100} onChange={(reps) => setItem(index, { reps })} />
              <NumberField allowEmpty label={t.training.secondsDone} value={item.seconds} min={1} max={900} onChange={(seconds) => setItem(index, { seconds })} />
              <IconButton icon={Trash2} label={`${t.common.remove} — ${item.name}`} onClick={() => set({ items: draft.items.filter((_, i) => i !== index) })} />
            </div>
          ))}
          <div className="inline-add">
            <Select label={t.training.movement} value={addId} onChange={setAddId} options={exercises.map((e) => ({ value: e.id, label: e.name }))} />
            <Button icon={Plus} onClick={() => set({ items: [...draft.items, { exerciseId: addId, name: exercises.find((e) => e.id === addId)!.name, sets: null, reps: null, seconds: null }] })}>{t.training.addMovement}</Button>
          </div>
        </fieldset>

        {scale(t.training.effort, draft.effort, (effort) => set({ effort }), t.training.effortScale)}
        <NumberField allowEmpty label={t.training.durationDone} value={draft.durationMin} min={1} max={240} onChange={(durationMin) => set({ durationMin })} />
        {scale(`${t.training.energy} (${t.common.optional})`, draft.energy, (energy) => set({ energy }), t.training.lowHigh)}
        {scale(`${t.training.mood} (${t.common.optional})`, draft.mood, (mood) => set({ mood }), t.training.lowHigh)}
        <TextArea className="span-2" label={`${t.common.notes} (${t.common.optional})`} value={draft.notes} onChange={(notes) => set({ notes })} rows={3} />
      </div>
      <p className="muted">{t.training.noBody}</p>
    </Modal>
  )
}

export function WorkoutEditor({ state }: { state: Extract<EditorState, { type: 'workout' }> }) {
  const { data, t, commit, closeEditor, newId } = useStore()
  const language = data.settings.language
  const exercises = allExercises(data.exercises, language)
  const existing = data.workouts.find((w) => w.id === state.id)
  const [draft, setDraft] = useState<Workout>(() => {
    if (existing) return existing
    const source = allWorkouts(data.workouts, language).find((w) => w.id === state.copyOf)
    return {
      id: newId(), name: source ? `${source.name} (${t.training.custom.toLowerCase()})` : '', description: source?.description ?? '',
      focus: source?.focus ?? 'custom', durationMin: source?.durationMin ?? 20, items: source ? source.items.map((i) => ({ ...i })) : [], demo: false,
    }
  })
  const [error, setError] = useState<string | null>(null)
  const [addId, setAddId] = useState(exercises[0]!.id)
  const dirty = useDirty(draft)
  const set = (patch: Partial<Workout>) => setDraft((d) => ({ ...d, ...patch }))
  const setItem = (index: number, patch: Partial<Workout['items'][number]>) => set({ items: draft.items.map((x, i) => (i === index ? { ...x, ...patch } : x)) })

  const save = async () => {
    const parsed = zWorkout.safeParse(draft)
    if (!parsed.success || draft.items.some((i) => i.setsMin > i.setsMax || i.amountMin > i.amountMax)) {
      return setError(!draft.name.trim() ? t.validation.required : !draft.items.length ? t.training.addExercise : t.validation.range(1, 300))
    }
    if (await commit({ put: { workouts: [parsed.data] } }, { message: t.toasts.saved })) closeEditor()
  }

  const addExercise = () => {
    const exercise = exercises.find((e) => e.id === addId)!
    set({ items: [...draft.items, { exerciseId: exercise.id, setsMin: 1, setsMax: 2, amountMin: exercise.min, amountMax: exercise.max }] })
  }

  return (
    <Modal
      dirty={dirty} title={existing ? t.training.editWorkout : t.training.newWorkout} size="large" onClose={closeEditor}
      footer={<><Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button><Button variant="primary" onClick={save}>{t.common.save}</Button></>}>
      <p className="callout callout-warn">{t.training.safety}</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-grid">
        <TextField label={t.training.workoutName} value={draft.name} onChange={(name) => set({ name })} autoFocus />
        <NumberField strict label={t.training.workoutDuration} value={draft.durationMin} min={5} max={90} onChange={(v) => set({ durationMin: v ?? 20 })} />
        <TextArea className="span-2" label={`${t.common.description} (${t.common.optional})`} value={draft.description} onChange={(description) => set({ description })} rows={2} />
      </div>
      {draft.items.map((item, index) => {
        const exercise = exercises.find((e) => e.id === item.exerciseId)
        return (
          <div key={`${item.exerciseId}-${index}`} className="movement-row template">
            <strong>{exercise?.name ?? item.exerciseId}</strong>
            <NumberField strict label={t.training.setsMin} value={item.setsMin} min={1} max={5} onChange={(v) => setItem(index, { setsMin: v ?? 1 })} />
            <NumberField strict label={t.training.setsMax} value={item.setsMax} min={1} max={5} onChange={(v) => setItem(index, { setsMax: v ?? 1 })} />
            <NumberField strict label={`${t.training.min} (${exercise?.unit === 'seconds' ? t.training.unitSeconds : t.training.unitReps})`} value={item.amountMin} min={1} max={300} onChange={(v) => setItem(index, { amountMin: v ?? 1 })} />
            <NumberField strict label={t.training.max} value={item.amountMax} min={1} max={300} onChange={(v) => setItem(index, { amountMax: v ?? 1 })} />
            <IconButton icon={Trash2} label={`${t.common.remove} — ${exercise?.name ?? ''}`} onClick={() => set({ items: draft.items.filter((_, i) => i !== index) })} />
          </div>
        )
      })}
      <div className="inline-add">
        <Select label={t.training.exercise} value={addId} onChange={setAddId} options={exercises.map((e) => ({ value: e.id, label: e.name }))} />
        <Button icon={Plus} onClick={addExercise}>{t.training.addExercise}</Button>
      </div>
    </Modal>
  )
}

export function ExerciseEditor({ id }: { id?: string }) {
  const { data, t, commit, closeEditor, newId, confirm, toast } = useStore()
  const existing = data.exercises.find((e) => e.id === id)
  const [draft, setDraft] = useState<Exercise>(() => existing ?? {
    id: newId(), name: '', explanation: '', technique: '', unit: 'reps', min: 6, max: 10, level: 1, easier: '', harder: '', restSec: 60, needsSupport: false, demo: false,
  })
  const [error, setError] = useState<string | null>(null)
  const dirty = useDirty(draft)
  const set = (patch: Partial<Exercise>) => setDraft((d) => ({ ...d, ...patch }))
  const save = async () => {
    const parsed = zExercise.safeParse(draft)
    if (!parsed.success || draft.min > draft.max) return setError(!draft.name.trim() ? t.validation.required : t.validation.range(1, 300))
    if (await commit({ put: { exercises: [parsed.data] } }, { message: t.toasts.saved })) closeEditor()
  }
  const remove = async () => {
    if (data.workouts.some((w) => w.items.some((i) => i.exerciseId === draft.id))) return toast({ tone: 'error', message: t.training.exerciseUsed })
    if (!(await confirm(t.training.deleteExerciseTitle, t.training.deleteExerciseBody(draft.name), t.common.delete))) return
    if (await commit({ remove: { exercises: [draft.id] } }, { message: t.toasts.deleted, undo: true })) closeEditor()
  }
  const text = (key: 'explanation' | 'technique' | 'easier' | 'harder', label: string) => (
    <TextArea className="span-2" label={label} value={draft[key]} onChange={(v) => set({ [key]: v.slice(0, key === 'easier' || key === 'harder' ? 500 : 1000) })} rows={2} />
  )
  return (
    <Modal
      dirty={dirty} title={existing ? t.training.editExercise : t.training.newExercise} onClose={closeEditor}
      footer={<>{existing && <Button variant="ghost" className="foot-start danger-text" icon={Trash2} onClick={remove}>{t.common.delete}</Button>}<Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button><Button variant="primary" onClick={save}>{t.common.save}</Button></>}>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-grid">
        <TextField className="span-2" label={t.training.exerciseName} value={draft.name} onChange={(name) => set({ name })} autoFocus />
        {text('explanation', t.training.explanation)}
        {text('technique', t.training.technique)}
        <Select label={t.training.unit} value={draft.unit} onChange={(unit) => set({ unit })} options={[{ value: 'reps', label: t.training.unitReps }, { value: 'seconds', label: t.training.unitSeconds }]} />
        <Select label={t.training.level} value={String(draft.level)} onChange={(v) => set({ level: v === '2' ? 2 : 1 })} options={[{ value: '1', label: t.training.level1 }, { value: '2', label: t.training.level2 }]} />
        <NumberField strict label={t.training.min} value={draft.min} min={1} max={300} onChange={(v) => set({ min: v ?? 1 })} />
        <NumberField strict label={t.training.max} value={draft.max} min={1} max={300} onChange={(v) => set({ max: v ?? 1 })} />
        <NumberField strict label={t.training.restSec} value={draft.restSec} min={15} max={300} step={5} onChange={(v) => set({ restSec: v ?? 60 })} />
        <span />
        {text('easier', t.training.easier)}
        {text('harder', `${t.training.harder} — ${t.training.harderOnly}`)}
        <div className="span-2"><Checkbox checked={draft.needsSupport} onChange={(needsSupport) => set({ needsSupport })} label={t.training.needsSupport} /></div>
      </div>
    </Modal>
  )
}
