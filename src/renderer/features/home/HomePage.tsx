import { BookOpenCheck, CalendarPlus, CalendarRange, Check, Lightbulb, Plus, SkipForward } from 'lucide-react'
import { calendarEntries, type CalendarEntry, type CalendarFilter } from '../../../domain/calendarEntries'
import { habitState, setHabitStatus } from '../../../domain/habits'
import { studyForDay } from '../../../domain/progress'
import { remindersForDate } from '../../../domain/reminders'
import { expandEvents } from '../../../domain/recurrence'
import { isOpenTask, isOverdue, sortTasks, taskDay } from '../../../domain/tasks'
import { sleepFor } from '../../../domain/timeline'
import { addDays, diffDays, minToTime } from '../../../shared/dates'
import { reminderMessage } from '../../../i18n'
import { capitalize } from '../../../i18n/format'
import { Badge, Button, IconButton, PageHeader, Panel, ProgressBar } from '../../components/ui'
import { useStore } from '../../state/store'
import { entryTitle, eventTitle, KIND_ICONS, kindClass, kindLabel } from '../labels'
import { useEntryActions } from '../schedule/useEntryActions'
import { TaskRow } from '../tasks/TaskRow'
import { DayTrack } from './DayTrack'

function NextItem({ label, entry }: { label: string; entry?: CalendarEntry }) {
  const { data, t, fmt, today } = useStore()
  const { open } = useEntryActions()
  if (!entry) return null
  const Icon = KIND_ICONS[entry.type]
  const when = entry.date === today ? t.common.today : entry.date === addDays(today, 1) ? t.common.tomorrow : capitalize(fmt.date(entry.date, 'medium'))
  return (
    <div className="next-item">
      <h3>{label}</h3>
      <button type="button" className={`next-button ${kindClass(entry.type)}`} onClick={() => open(entry)}>
        <Icon aria-hidden="true" size={18} className="kind-icon" />
        <span>
          <strong>{entryTitle(t, data, entry)}</strong>
          <span className="muted">{when}, {minToTime(entry.start!)} – {minToTime(entry.end!)} · {kindLabel(t, entry.type)}</span>
        </span>
      </button>
    </div>
  )
}

export function HomePage() {
  const { data, t, fmt, today, now, openEditor, navigate, commit } = useStore()
  const nowMin = Number(now.slice(0, 2)) * 60 + Number(now.slice(3))
  const upcoming = calendarEntries(data, today, addDays(today, 13), new Set<CalendarFilter>(['school', 'activity', 'study', 'workout']))
    .filter((e) => e.type !== 'journal' && e.start !== null && (e.date > today || e.end! > nowMin) && !e.done && e.item?.event.sessionStatus !== 'skipped')
  const nextActivity = upcoming.find((e) => e.filter === 'activity' || e.filter === 'workout' || e.filter === 'study')
  const nextCommitment = upcoming.find((e) => e.filter === 'school' || e.filter === 'activity')

  const todayTasks = sortTasks(
    data.tasks.filter((x) => x.status !== 'cancelled' && (taskDay(x) === today || x.dueDate === today || x.completedDate === today)),
    'priority',
  )
  const doneCount = todayTasks.filter((x) => x.status === 'done').length
  const dueSoon = sortTasks(data.tasks.filter((x) => isOpenTask(x) && x.dueDate && x.dueDate > today && diffDays(today, x.dueDate) <= 7), 'due')
  const overdue = data.tasks.filter((x) => isOverdue(x, today))
  const exams = data.exams.filter((e) => e.date >= today && diffDays(today, e.date) <= 14).sort((a, b) => a.date.localeCompare(b.date))

  const study = studyForDay(data, today)
  const sleep = sleepFor(data, today)
  const occurrences = expandEvents(data, today, today)
  const workout = occurrences.find((o) => o.event.kind === 'workout' && o.event.sessionStatus === 'planned')
  const sportActivity = occurrences.find((o) => o.event.kind === 'activity' && o.event.isSport)
  const trained = data.workoutLogs.some((l) => l.date === today)

  const habits = data.habits.filter((h) => h.active && habitState(h, today, data.habitLogs) !== 'not_scheduled')
  const reminders = remindersForDate(data, today).filter((r) => r.time >= now)

  const hasWeek = data.events.some((e) => e.recurrence)
  const hasTask = data.tasks.length > 0
  const isNew = !hasWeek || !hasTask || !data.plans.length
  const message = t.home.messages[Math.abs(diffDays('2026-01-01', today)) % t.home.messages.length]!

  return (
    <>
      <PageHeader title={capitalize(fmt.date(today, 'long'))} subtitle={message} actions={
        <Button variant="primary" icon={CalendarRange} onClick={() => openEditor({ type: 'generator' })}>{t.home.planWeek}</Button>
      } />
      <div className="quick-bar">
        <Button icon={Plus} onClick={() => openEditor({ type: 'task', defaults: { category: 'personal', preferredDate: today } })}>{t.home.addTask}</Button>
        <Button icon={BookOpenCheck} onClick={() => openEditor({ type: 'task', defaults: { category: 'homework' } })}>{t.home.addHomework}</Button>
        <Button icon={CalendarPlus} onClick={() => openEditor({ type: 'event', defaults: { kind: 'event', date: today } })}>{t.home.addEvent}</Button>
        <Button icon={Lightbulb} onClick={() => openEditor({ type: 'note', defaults: { type: 'idea' } })}>{t.home.addNote}</Button>
      </div>

      {isNew && (
        <Panel title={t.home.startTitle} className="start-panel">
          <ol className="start-steps">
            {[
              { done: hasWeek, title: t.home.startWeek, help: t.home.startWeekHelp, run: () => navigate('school') },
              { done: hasTask, title: t.home.startTask, help: t.home.startTaskHelp, run: () => openEditor({ type: 'task', defaults: { category: 'homework' } }) },
              { done: data.plans.length > 0, title: t.home.startPlan, help: t.home.startPlanHelp, run: () => openEditor({ type: 'generator' }) },
            ].map((step) => (
              <li key={step.title} className={step.done ? 'is-done' : ''}>
                <button type="button" onClick={step.run}>
                  <strong>{step.done && <Check aria-label={t.common.done} size={15} />} {step.title}</strong>
                  <span className="muted">{step.help}</span>
                </button>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <DayTrack />

      <div className="home-grid">
        <div className="stack">
          <Panel title={t.home.todayTasks}>
            {todayTasks.length === 0 ? <p className="muted">{t.home.noTodayTasks}</p> : (
              <>
                <p className="progress-label">{t.home.progress(doneCount, todayTasks.length)}</p>
                <ProgressBar value={doneCount} max={todayTasks.length} label={t.home.progress(doneCount, todayTasks.length)} />
                <ul className="task-list">{todayTasks.map((task) => <TaskRow key={task.id} task={task} compact />)}</ul>
              </>
            )}
          </Panel>

          <Panel title={t.home.upcoming}>
            {!dueSoon.length && !overdue.length && !exams.length && <p className="muted">{t.home.noUpcoming}</p>}
            {overdue.length > 0 && (
              <>
                <h3 className="subhead">{t.home.overdue}</h3>
                <ul className="task-list">{overdue.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} compact />)}</ul>
              </>
            )}
            {exams.length > 0 && (
              <ul className="plain-list rows">
                {exams.map((exam) => (
                  <li key={exam.id}>
                    <button type="button" className="link-row" onClick={() => openEditor({ type: 'exam', id: exam.id })}>
                      <Badge tone="danger">{t.kinds.exam}</Badge>
                      <span>{exam.title}</span>
                      <span className="muted">{capitalize(t.school.inDays(diffDays(today, exam.date)))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {dueSoon.length > 0 && <ul className="task-list">{dueSoon.slice(0, 6).map((task) => <TaskRow key={task.id} task={task} compact />)}</ul>}
          </Panel>
        </div>

        <div className="stack">
          <Panel title={t.home.next}>
            {nextActivity || nextCommitment ? (
              <>
                <NextItem label={t.home.nextCommitment} entry={nextCommitment} />
                {nextActivity?.key !== nextCommitment?.key && <NextItem label={t.home.nextActivity} entry={nextActivity} />}
              </>
            ) : <p className="muted">{t.home.nothingNext}</p>}
          </Panel>

          <Panel title={t.home.habits} actions={<Button small variant="ghost" onClick={() => navigate('habits')}>{t.nav.habits}</Button>}>
            {habits.length === 0 ? <p className="muted">{t.home.noHabits}</p> : (
              <ul className="plain-list rows">
                {habits.map((habit) => {
                  const state = habitState(habit, today, data.habitLogs)
                  return (
                    <li key={habit.id} className="habit-today">
                      <button type="button" className={`task-check${state === 'done' ? ' is-checked' : ''}`} aria-pressed={state === 'done'} aria-label={`${t.habits.markDone} — ${habit.title}`}
                        onClick={() => void commit(setHabitStatus(habit.id, today, state === 'done' ? null : 'done', habit.demo))}>
                        {state === 'done' && <Check aria-hidden="true" size={15} />}
                      </button>
                      <span className={state === 'skipped' ? 'muted' : ''}>{habit.title}{state === 'skipped' ? ` (${t.habits.states.skipped.toLowerCase()})` : ''}</span>
                      {state === 'pending' && <IconButton icon={SkipForward} label={`${t.habits.skip} — ${habit.title}`} onClick={() => void commit(setHabitStatus(habit.id, today, 'skipped', habit.demo))} />}
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          <Panel title={t.home.study}>
            {study.planned === 0 && study.done === 0 ? <p className="muted">{t.home.studyUnknown}</p> : (
              <dl className="facts">
                <div><dt>{t.home.planned}</dt><dd>{fmt.duration(study.planned)}</dd></div>
                <div><dt>{t.home.recorded}</dt><dd>{fmt.duration(study.done)}</dd></div>
              </dl>
            )}
          </Panel>

          <Panel title={t.home.sport}>
            {workout ? (
              <button type="button" className="link-row" onClick={() => openEditor({ type: 'event', id: workout.event.id, occurrenceDate: today })}>
                <span><strong>{eventTitle(t, data, workout.event)}</strong> <span className="muted">{workout.event.start} – {workout.event.end}</span></span>
              </button>
            ) : trained ? <p>{t.home.sportDone}</p>
              : sportActivity ? <p>{t.home.sportActivity} : <strong>{eventTitle(t, data, sportActivity.event)}</strong> ({sportActivity.event.start})</p>
                : <p className="muted">{t.home.sportRest}</p>}
            <Button small variant="ghost" onClick={() => navigate('training')}>{t.nav.training}</Button>
          </Panel>

          <Panel title={t.home.sleep}>
            <dl className="facts">
              <div><dt>{t.home.wake}</dt><dd>{sleep.wake}</dd></div>
              <div><dt>{t.home.bed}</dt><dd>{sleep.bed}</dd></div>
            </dl>
          </Panel>

          {data.settings.notifications.enabled && (
            <Panel title={t.home.reminders}>
              {reminders.length === 0 ? <p className="muted">{t.home.remindersNone}</p> : (
                <ul className="plain-list rows">
                  {reminders.slice(0, 5).map((r) => {
                    const text = reminderMessage(t, r)
                    return <li key={r.key}><span className="row-date">{r.time}</span><span>{text.title} : {text.body}</span></li>
                  })}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
