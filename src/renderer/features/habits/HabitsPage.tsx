import { Check, Minus, Pause, Pencil, Play, Plus, Repeat, SkipForward, X } from 'lucide-react'
import { doneInRange, habitState, regularity, setHabitStatus, type HabitState } from '../../../domain/habits'
import { addDays, dateRange, startOfWeek } from '../../../shared/dates'
import type { Habit } from '../../../shared/schema'
import { Badge, Button, EmptyState, IconButton, PageHeader } from '../../components/ui'
import { useStore } from '../../state/store'

function HabitCard({ habit }: { habit: Habit }) {
  const { data, t, fmt, today, openEditor, commit, stamp } = useStore()
  const state = habitState(habit, today, data.habitLogs)
  const first = addDays(startOfWeek(today, data.settings.weekStartsOn), -21)
  const days = dateRange(first, addDays(first, 27))
  const month = regularity(habit, data.habitLogs, addDays(today, -27), today)
  const monday = startOfWeek(today)

  // Click cycle: nothing recorded, done, skipped, cleared.
  const cycle = (date: string) => {
    const log = data.habitLogs.find((l) => l.habitId === habit.id && l.date === date)
    const next = !log ? 'done' : log.status === 'done' ? 'skipped' : null
    void commit(setHabitStatus(habit.id, date, next, habit.demo))
  }
  const set = (value: 'done' | 'skipped' | null) => void commit(setHabitStatus(habit.id, today, value, habit.demo))
  const icon = (value: HabitState) => (value === 'done' ? <Check aria-hidden="true" size={13} /> : value === 'skipped' ? <Minus aria-hidden="true" size={13} /> : null)

  const rhythm =
    habit.frequency === 'daily' ? t.habits.daily
      : habit.frequency === 'weekly' ? t.habits.weekCount(doneInRange(habit, data.habitLogs, monday, addDays(monday, 6)), habit.timesPerWeek)
        : habit.days.map((d) => fmt.weekday(d, 'short')).join(', ')

  return (
    <article className={`card habit-card${habit.active ? '' : ' is-past'}`}>
      <header>
        <h2>{habit.title}</h2>
        <div className="card-tools">
          <IconButton icon={habit.active ? Pause : Play} label={`${habit.active ? t.habits.deactivate : t.habits.activate} — ${habit.title}`}
            onClick={() => void commit({ put: { habits: [{ ...habit, active: !habit.active, updatedAt: stamp() }] } }, { message: t.toasts.saved, undo: true })} />
          <IconButton icon={Pencil} label={`${t.common.edit} — ${habit.title}`} onClick={() => openEditor({ type: 'habit', id: habit.id })} />
        </div>
      </header>
      <p className="muted">{t.habits.categories[habit.category]} · {rhythm}{habit.reminderTime ? ` · ${habit.reminderTime}` : ''}</p>
      {habit.description && <p>{habit.description}</p>}
      {!habit.active ? <Badge>{t.habits.inactive}</Badge> : (
        <div className="habit-actions">
          <span>{t.habits.today} : <strong>{t.habits.states[state]}</strong></span>
          <Button small variant={state === 'done' ? 'primary' : 'secondary'} icon={Check} aria-pressed={state === 'done'} onClick={() => set(state === 'done' ? null : 'done')}>{t.habits.markDone}</Button>
          <Button small icon={SkipForward} aria-pressed={state === 'skipped'} onClick={() => set(state === 'skipped' ? null : 'skipped')}>{t.habits.skip}</Button>
          {(state === 'done' || state === 'skipped') && <Button small variant="ghost" icon={X} onClick={() => set(null)}>{t.habits.clear}</Button>}
        </div>
      )}
      <div className="history-grid" role="group" aria-label={t.habits.history}>
        {dateRange(first, addDays(first, 6)).map((date) => <span key={date} aria-hidden="true">{fmt.date(date, 'medium').slice(0, 2)}</span>)}
        {days.map((date) => {
          const value = habitState(habit, date, data.habitLogs)
          const future = date > today
          const label = t.habits.cell(habit.title, fmt.date(date, 'long'), t.habits.states[value])
          return (
            <button key={date} type="button" className={`h-${value}${date === today ? ' is-today' : ''}`} disabled={future || date < habit.startDate} aria-label={label} title={label} onClick={() => cycle(date)}>
              {icon(value) ?? Number(date.slice(8))}
            </button>
          )
        })}
      </div>
      {month.expected > 0 && <p className="muted">{t.habits.regularity(month.done, month.expected)}</p>}
    </article>
  )
}

export function HabitsPage() {
  const { data, t, openEditor } = useStore()
  const habits = [...data.habits].sort((a, b) => Number(b.active) - Number(a.active))
  const ideas = t.habits.ideaList.filter((idea) => !data.habits.some((h) => h.title === idea.title))
  return (
    <>
      <PageHeader title={t.habits.title} subtitle={t.habits.subtitle} actions={<Button variant="primary" icon={Plus} onClick={() => openEditor({ type: 'habit' })}>{t.habits.add}</Button>} />
      {habits.length === 0 && (
        <EmptyState icon={Repeat} text={t.habits.empty}>
          <Button variant="primary" onClick={() => openEditor({ type: 'habit' })}>{t.habits.add}</Button>
        </EmptyState>
      )}
      {habits.length > 0 && <p className="field-hint">{t.habits.historyHelp}</p>}
      <div className="card-grid">{habits.map((habit) => <HabitCard key={habit.id} habit={habit} />)}</div>
      {ideas.length > 0 && (
        <section className="ideas">
          <h2>{t.habits.ideas}</h2>
          <div className="chip-row">
            {ideas.map((idea) => (
              <Button key={idea.title} small icon={Plus} onClick={() => openEditor({ type: 'habit', defaults: { title: idea.title, category: idea.category as Habit['category'] } })}>{idea.title}</Button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
