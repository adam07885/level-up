import { BookOpenCheck, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Palmtree, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { calendarEntries, type CalendarFilter } from '../../../domain/calendarEntries'
import { isOpenTask, sortTasks } from '../../../domain/tasks'
import { addDays, dateRange, diffDays, startOfWeek } from '../../../shared/dates'
import { zHoliday, type Exam } from '../../../shared/schema'
import { capitalize } from '../../../i18n/format'
import { DateField, INVALID } from '../../components/fields'
import { Badge, Button, Checkbox, EmptyState, IconButton, PageHeader, Segmented, Tabs, TextField } from '../../components/ui'
import { useStore } from '../../state/store'
import { AgendaList, TimeGrid } from '../schedule/ScheduleViews'
import { TaskRow } from '../tasks/TaskRow'
import { SubjectsPanel } from './SubjectsPanel'
import { UsualWeekEditor } from './UsualWeekEditor'

type Tab = 'timetable' | 'week' | 'homework' | 'exams' | 'subjects' | 'holidays'
const TIMETABLE = new Set<CalendarFilter>(['school', 'commute', 'activity', 'exam', 'pause'])

function Timetable() {
  const { data, t, today, openEditor } = useStore()
  const [view, setView] = useState<'week' | 'day' | 'list'>('week')
  const [cursor, setCursor] = useState(today)
  const start = startOfWeek(cursor, data.settings.weekStartsOn)
  const dates = view === 'day' ? [cursor] : dateRange(start, addDays(start, 6))
  const entries = calendarEntries(data, dates[0]!, dates[dates.length - 1]!, TIMETABLE)
  const step = view === 'day' ? 1 : 7
  return (
    <div className="stack">
      <div className="toolbar">
        <div className="toolbar-group">
          <IconButton icon={ChevronLeft} label={t.planning.previous} onClick={() => setCursor(addDays(cursor, -step))} />
          <Button small onClick={() => setCursor(today)}>{view === 'day' ? t.common.today : t.planning.thisWeek}</Button>
          <IconButton icon={ChevronRight} label={t.planning.next} onClick={() => setCursor(addDays(cursor, step))} />
        </div>
        <DateField className="compact" label={view === 'day' ? t.common.date : t.planning.startDate} value={dates[0]!} onChange={(v) => v && v !== INVALID && setCursor(v)} />
        <Segmented hideLegend legend={t.planning.viewLabel} value={view} onChange={setView} options={[{ value: 'week', label: t.planning.viewWeek }, { value: 'day', label: t.planning.viewDay }, { value: 'list', label: t.planning.viewList }]} />
        <Button icon={Plus} onClick={() => openEditor({ type: 'event', defaults: { kind: 'course', date: dates[0] } })}>{t.school.addLesson}</Button>
      </div>
      {entries.length === 0 ? <EmptyState icon={CalendarDays} text={t.school.timetableEmpty} />
        : view === 'list' ? <AgendaList dates={dates} entries={entries} showEmptyDays />
          : <TimeGrid dates={dates} entries={entries} onDayClick={view === 'week' ? (d) => { setCursor(d); setView('day') } : undefined} />}
    </div>
  )
}

function Homework() {
  const { data, t, openEditor } = useStore()
  const [showDone, setShowDone] = useState(false)
  const homework = sortTasks(data.tasks.filter((x) => (x.category === 'homework' || x.category === 'revision') && (showDone || isOpenTask(x))), 'due')
  return (
    <div className="stack">
      <div className="toolbar">
        <Button variant="primary" icon={BookOpenCheck} onClick={() => openEditor({ type: 'task', defaults: { category: 'homework' } })}>{t.school.addHomework}</Button>
        <Checkbox checked={showDone} onChange={setShowDone} label={t.school.showDone} />
      </div>
      {homework.length === 0 ? <EmptyState icon={BookOpenCheck} text={t.school.homeworkEmpty} />
        : <ul className="task-list boxed">{homework.map((task) => <TaskRow key={task.id} task={task} />)}</ul>}
    </div>
  )
}

function Exams() {
  const { data, t, fmt, today, openEditor, commit, stamp } = useStore()
  const exams = [...data.exams].sort((a, b) => Number(a.date < today) - Number(b.date < today) || a.date.localeCompare(b.date))
  const toggle = (exam: Exam, topicId: string, reviewed: boolean) =>
    void commit({ put: { exams: [{ ...exam, topics: exam.topics.map((x) => (x.id === topicId ? { ...x, reviewed } : x)), updatedAt: stamp() }] } })
  return (
    <div className="stack">
      <div className="toolbar">
        <Button variant="primary" icon={Plus} onClick={() => openEditor({ type: 'exam' })}>{t.school.addExam}</Button>
        <span className="muted">{t.school.noGrades}</span>
      </div>
      {exams.length === 0 && <EmptyState icon={ClipboardCheck} text={t.school.examsEmpty} />}
      <div className="card-grid">
        {exams.map((exam) => {
          const subject = data.subjects.find((s) => s.id === exam.subjectId)
          const reviewed = exam.topics.filter((x) => x.reviewed).length
          const sessions = data.tasks.filter((x) => x.examId === exam.id)
          const past = exam.date < today
          return (
            <article key={exam.id} className={`card${past ? ' is-past' : ''}`}>
              <header>
                <h2>{exam.title}</h2>
                <Badge tone={past ? 'neutral' : 'danger'}>{past ? t.school.past : capitalize(t.school.inDays(diffDays(today, exam.date)))}</Badge>
              </header>
              <p className="muted">{capitalize(fmt.date(exam.date, 'long'))}{exam.time ? `, ${exam.time}` : ''}{subject ? ` · ${subject.name}` : ''}</p>
              {exam.topics.length > 0 && (
                <>
                  <p className="progress-label">{t.school.reviewedCount(reviewed, exam.topics.length)}</p>
                  <ul className="plain-list">
                    {exam.topics.map((topic) => <li key={topic.id}><Checkbox checked={topic.reviewed} label={topic.title} onChange={(v) => toggle(exam, topic.id, v)} /></li>)}
                  </ul>
                </>
              )}
              {sessions.length > 0 && <p className="muted">{t.tasks.title} : {sessions.filter((x) => x.status === 'done').length}/{sessions.length} — {t.categories.revision.toLowerCase()}</p>}
              <div className="chip-row">
                {!past && <Button small onClick={() => openEditor({ type: 'revision', id: exam.id })}>{t.school.propose}</Button>}
                <Button small variant="ghost" onClick={() => openEditor({ type: 'exam', id: exam.id })}>{t.common.edit}</Button>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

function Holidays() {
  const { data, t, fmt, commit, confirm, newId } = useStore()
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = async () => {
    const parsed = zHoliday.safeParse({ id: newId(), title, start, end })
    if (!parsed.success) return setError(!title.trim() ? t.validation.required : start && end && end < start ? t.validation.endDate : t.validation.date)
    if (await commit({ put: { holidays: [parsed.data] } }, { message: t.toasts.saved })) {
      setTitle('')
      setStart('')
      setEnd('')
      setError(null)
    }
  }
  return (
    <div className="stack">
      {data.holidays.length === 0 && <EmptyState icon={Palmtree} text={t.school.holidaysEmpty} />}
      <ul className="plain-list rows">
        {[...data.holidays].sort((a, b) => a.start.localeCompare(b.start)).map((h) => (
          <li key={h.id}>
            <strong>{h.title}</strong>
            <span className="muted">{fmt.date(h.start, 'medium')} – {fmt.date(h.end, 'medium')}</span>
            <IconButton icon={Trash2} label={`${t.common.delete} — ${h.title}`} onClick={async () => {
              if (await confirm(t.school.deleteHolidayTitle, t.school.deleteHolidayBody(h.title), t.common.delete)) await commit({ remove: { holidays: [h.id] } }, { message: t.toasts.deleted, undo: true })
            }} />
          </li>
        ))}
      </ul>
      <form className="field-row" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <TextField label={t.school.holidayName} value={title} onChange={setTitle} maxLength={80} />
        <DateField label={t.school.holidayStart} value={start} onChange={setStart} />
        <DateField label={t.school.holidayEnd} value={end} onChange={setEnd} />
        <Button type="submit" icon={Plus}>{t.school.addHoliday}</Button>
      </form>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

export function SchoolPage() {
  const { data, t } = useStore()
  const [tab, setTab] = useState<Tab>(() => (data.events.some((e) => e.recurrence) ? 'timetable' : 'week'))
  return (
    <>
      <PageHeader title={t.school.title} />
      <Tabs label={t.school.title} value={tab} onChange={setTab} tabs={[
        { value: 'timetable', label: t.school.tabTimetable }, { value: 'week', label: t.school.tabWeek }, { value: 'homework', label: t.school.tabHomework },
        { value: 'exams', label: t.school.tabExams }, { value: 'subjects', label: t.school.tabSubjects }, { value: 'holidays', label: t.school.tabHolidays },
      ]} />
      <div role="tabpanel" className="tabpanel">
        {tab === 'timetable' && <Timetable />}
        {tab === 'week' && <UsualWeekEditor />}
        {tab === 'homework' && <Homework />}
        {tab === 'exams' && <Exams />}
        {tab === 'subjects' && <SubjectsPanel />}
        {tab === 'holidays' && <Holidays />}
      </div>
    </>
  )
}
