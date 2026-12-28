import { Copy, Dumbbell, NotebookPen, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { allExercises, allWorkouts, COOLDOWN, WARMUP, type ExerciseView, type WorkoutView } from '../../../content/exercises'
import { addDays, startOfWeek } from '../../../shared/dates'
import { capitalize } from '../../../i18n/format'
import { Badge, Button, EmptyState, IconButton, PageHeader, Tabs } from '../../components/ui'
import { useStore } from '../../state/store'

function ExerciseDetails({ exercise }: { exercise: ExerciseView }) {
  const { t } = useStore()
  return (
    <div className="exercise-details">
      {exercise.explanation && <p>{exercise.explanation}</p>}
      <dl>
        {exercise.technique && <div><dt>{t.training.technique}</dt><dd>{exercise.technique}</dd></div>}
        {exercise.easier && <div><dt>{t.training.easier}</dt><dd>{exercise.easier}</dd></div>}
        {exercise.harder && <div><dt>{t.training.harder}</dt><dd>{exercise.harder} <em>{t.training.harderOnly}</em></dd></div>}
      </dl>
      <p className="muted">{t.training.rest(exercise.restSec)}</p>
      {exercise.needsSupport && <p className="support-note"><ShieldAlert aria-hidden="true" size={15} /> {t.training.support}</p>}
    </div>
  )
}

function WorkoutDetails({ workout, exercises }: { workout: WorkoutView; exercises: ExerciseView[] }) {
  const { data, t, openEditor, commit, confirm } = useStore()
  const language = data.settings.language
  const remove = async () => {
    if (!(await confirm(t.training.deleteWorkoutTitle, t.training.deleteWorkoutBody(workout.name), t.common.delete))) return
    await commit({ remove: { workouts: [workout.id] } }, { message: t.toasts.deleted, undo: true })
  }
  return (
    <article className="workout-detail" aria-label={workout.name}>
      <header>
        <div>
          <h2>{workout.name}</h2>
          <p className="muted">{workout.description} {fmtMinutes(workout.durationMin)}</p>
        </div>
        <div className="chip-row">
          <Button variant="primary" icon={NotebookPen} onClick={() => openEditor({ type: 'workoutLog', workoutId: workout.id })}>{t.training.log}</Button>
          {workout.custom
            ? <><Button icon={Pencil} onClick={() => openEditor({ type: 'workout', id: workout.id })}>{t.common.edit}</Button><Button variant="ghost" icon={Trash2} onClick={remove}>{t.common.delete}</Button></>
            : <Button icon={Copy} onClick={() => openEditor({ type: 'workout', copyOf: workout.id })}>{t.training.customize}</Button>}
        </div>
      </header>
      <h3>{t.training.warmup}</h3>
      <ul>{WARMUP[language].map((step) => <li key={step}>{step}</li>)}</ul>
      <h3>{t.training.mainPart}</h3>
      <p className="muted">{t.training.rangeNote}</p>
      <ol className="exercise-list">
        {workout.items.map((item, index) => {
          const exercise = exercises.find((e) => e.id === item.exerciseId)
          if (!exercise) return null
          const amount = exercise.unit === 'reps' ? t.training.reps(item.amountMin, item.amountMax) : t.training.seconds(item.amountMin, item.amountMax)
          return (
            <li key={`${item.exerciseId}-${index}`}>
              <details>
                <summary>
                  <span className="exercise-name">{exercise.name}</span>
                  <span className="muted">{t.training.sets(item.setsMin, item.setsMax)}, {amount}{exercise.perSide ? ` ${t.training.perSide}` : ''}</span>
                  <Badge>{exercise.level === 1 ? t.training.level1 : t.training.level2}</Badge>
                  {exercise.needsSupport && <ShieldAlert aria-label={t.training.needsSupport} size={15} />}
                </summary>
                <ExerciseDetails exercise={exercise} />
              </details>
            </li>
          )
        })}
      </ol>
      <h3>{t.training.cooldown}</h3>
      <ul>{COOLDOWN[language].map((step) => <li key={step}>{step}</li>)}</ul>
    </article>
  )
}

const fmtMinutes = (minutes: number) => `(${minutes} min)`

export function TrainingPage() {
  const { data, t, fmt, today, openEditor } = useStore()
  const [tab, setTab] = useState<'sessions' | 'journal' | 'exercises'>('sessions')
  const language = data.settings.language
  const workouts = allWorkouts(data.workouts, language)
  const exercises = allExercises(data.exercises, language)
  const [selected, setSelected] = useState(workouts[0]!.id)
  const workout = workouts.find((w) => w.id === selected) ?? workouts[0]!
  const logs = [...data.workoutLogs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const weekStart = startOfWeek(today, data.settings.weekStartsOn)
  const weekCount = logs.filter((l) => l.date >= weekStart && l.date <= addDays(weekStart, 6)).length
  const recent = logs.some((l) => l.date >= addDays(today, -1))

  return (
    <>
      <PageHeader title={t.training.title} subtitle={t.training.subtitle} actions={
        <Button icon={NotebookPen} onClick={() => openEditor({ type: 'workoutLog' })}>{t.training.logFree}</Button>
      } />
      <aside className="safety" aria-label={t.training.safetyTitle}>
        <ShieldAlert aria-hidden="true" size={20} />
        <p><strong>{t.training.safetyTitle}.</strong> {t.training.safety}</p>
      </aside>
      <Tabs label={t.training.title} value={tab} onChange={setTab} tabs={[
        { value: 'sessions', label: t.training.tabSessions }, { value: 'journal', label: t.training.tabJournal }, { value: 'exercises', label: t.training.tabExercises },
      ]} />
      <div role="tabpanel" className="tabpanel">
        {tab === 'sessions' && (
          <>
            {recent && <p className="callout">{t.training.recent}</p>}
            <div className="split">
              <nav className="split-list" aria-label={t.training.tabSessions}>
                {workouts.map((w) => (
                  <button key={w.id} type="button" aria-current={w.id === workout.id ? 'true' : undefined} onClick={() => setSelected(w.id)}>
                    <strong>{w.name}</strong>
                    <span className="muted">{w.durationMin} min{w.custom ? ` · ${t.training.custom}` : ''}</span>
                  </button>
                ))}
                <Button icon={Plus} onClick={() => openEditor({ type: 'workout' })}>{t.training.newWorkout}</Button>
              </nav>
              <WorkoutDetails workout={workout} exercises={exercises} />
            </div>
          </>
        )}
        {tab === 'journal' && (
          <div className="stack">
            <p className="muted">{t.training.weekCount(weekCount)}. {t.training.noBody}</p>
            {logs.length === 0 ? (
              <EmptyState icon={Dumbbell} text={t.training.journalEmpty}>
                <Button variant="primary" onClick={() => openEditor({ type: 'workoutLog' })}>{t.training.logTitle}</Button>
              </EmptyState>
            ) : (
              <ul className="plain-list rows boxed">
                {logs.map((log) => (
                  <li key={log.id}>
                    <button type="button" className="link-row" onClick={() => openEditor({ type: 'workoutLog', id: log.id })}>
                      <span className="row-date">{capitalize(fmt.date(log.date, 'medium'))}</span>
                      <strong>{log.name}</strong>
                      <Badge tone={log.status === 'completed' ? 'ok' : 'neutral'}>{t.training[log.status]}</Badge>
                      <span className="muted">
                        {[log.durationMin && fmt.duration(log.durationMin), log.effort && `${t.training.effort} : ${t.training.effortScale[log.effort - 1]}`].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {tab === 'exercises' && (
          <div className="stack">
            <div><Button icon={Plus} onClick={() => openEditor({ type: 'exercise' })}>{t.training.newExercise}</Button></div>
            <p className="muted">{t.training.rangeNote}</p>
            <ul className="plain-list exercise-list">
              {exercises.map((exercise) => (
                <li key={exercise.id}>
                  <details>
                    <summary>
                      <span className="exercise-name">{exercise.name}</span>
                      <span className="muted">{exercise.unit === 'reps' ? t.training.reps(exercise.min, exercise.max) : t.training.seconds(exercise.min, exercise.max)}{exercise.perSide ? ` ${t.training.perSide}` : ''}</span>
                      <Badge>{exercise.level === 1 ? t.training.level1 : t.training.level2}</Badge>
                      {exercise.custom && <Badge tone="accent">{t.training.custom}</Badge>}
                    </summary>
                    <ExerciseDetails exercise={exercise} />
                    {exercise.custom && <IconButton icon={Pencil} label={`${t.common.edit} — ${exercise.name}`} onClick={() => openEditor({ type: 'exercise', id: exercise.id })} />}
                  </details>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  )
}
