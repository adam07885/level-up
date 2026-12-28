import { BookOpenCheck, ListChecks, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { filterTasks, groupByDay, sortTasks, type TaskFilters } from '../../../domain/tasks'
import { PRIORITIES, TASK_STATUSES } from '../../../shared/schema'
import { capitalize } from '../../../i18n/format'
import { Button, Checkbox, EmptyState, Field, PageHeader, Select } from '../../components/ui'
import { useStore } from '../../state/store'
import { categoryOptions } from '../labels'
import { TaskRow } from './TaskRow'

const DEFAULT_FILTERS: TaskFilters = { when: 'all', status: 'open' }

export function TasksPage() {
  const { data, t, fmt, today, openEditor } = useStore()
  const [filters, setFilters] = useState<TaskFilters>(DEFAULT_FILTERS)
  const [order, setOrder] = useState<'due' | 'priority' | 'duration'>('due')
  const [grouped, setGrouped] = useState(false)
  const set = (patch: Partial<TaskFilters>) => setFilters((f) => ({ ...f, ...patch }))
  const list = sortTasks(filterTasks(data.tasks, filters, today), order)
  const any = [{ value: '' as const, label: t.common.all }]

  return (
    <>
      <PageHeader title={t.tasks.title} actions={
        <>
          <Button icon={BookOpenCheck} onClick={() => openEditor({ type: 'task', defaults: { category: 'homework' } })}>{t.tasks.newHomework}</Button>
          <Button variant="primary" icon={Plus} onClick={() => openEditor({ type: 'task', defaults: { category: 'personal' } })}>{t.tasks.newTask}</Button>
        </>
      } />

      <div className="filters">
        <Field label={t.common.search}>
          {(aria) => (
            <div className="search-input">
              <Search aria-hidden="true" size={15} />
              <input {...aria} type="search" value={filters.query ?? ''} onChange={(e) => set({ query: e.target.value })} />
            </div>
          )}
        </Field>
        <Select label={t.tasks.filterWhen} value={filters.when ?? 'all'} onChange={(when) => set({ when })} options={[
          { value: 'all', label: t.tasks.whenAll }, { value: 'today', label: t.tasks.whenToday }, { value: 'week', label: t.tasks.whenWeek },
          { value: 'overdue', label: t.tasks.whenOverdue }, { value: 'nodate', label: t.tasks.whenNoDate },
        ]} />
        <Select label={t.tasks.filterStatus} value={filters.status ?? ''} onChange={(v) => set({ status: (v || undefined) as TaskFilters['status'] })} options={[
          { value: 'open', label: t.tasks.statusOpen }, ...any, ...TASK_STATUSES.map((value) => ({ value, label: t.status[value] })),
        ]} />
        <Select label={t.tasks.filterCategory} value={filters.category ?? ''} onChange={(v) => set({ category: v || undefined })} options={[...any, ...categoryOptions(t, data)]} />
        <Select label={t.tasks.filterSubject} value={filters.subjectId ?? ''} onChange={(v) => set({ subjectId: v || undefined })} options={[...any, ...data.subjects.map((s) => ({ value: s.id, label: s.name }))]} />
        <Select label={t.tasks.filterPriority} value={filters.priority ?? ''} onChange={(v) => set({ priority: (v || undefined) as TaskFilters['priority'] })} options={[...any, ...PRIORITIES.map((value) => ({ value, label: t.priority[value] }))]} />
        <Select label={t.tasks.sort} value={order} onChange={setOrder} options={[{ value: 'due', label: t.tasks.sortDue }, { value: 'priority', label: t.tasks.sortPriority }, { value: 'duration', label: t.tasks.sortDuration }]} />
        <Checkbox checked={grouped} onChange={setGrouped} label={t.tasks.groupByDay} />
      </div>

      {data.tasks.length === 0 ? (
        <EmptyState icon={ListChecks} text={t.tasks.empty}>
          <Button variant="primary" onClick={() => openEditor({ type: 'task', defaults: { category: 'homework' } })}>{t.tasks.newHomework}</Button>
        </EmptyState>
      ) : list.length === 0 ? (
        <EmptyState icon={Search} text={t.tasks.emptyFiltered}>
          <Button onClick={() => setFilters(DEFAULT_FILTERS)}>{t.tasks.clearFilters}</Button>
        </EmptyState>
      ) : grouped ? (
        groupByDay(list).map((group) => (
          <section key={group.date ?? 'none'} className="task-group">
            <h2>{group.date ? capitalize(fmt.date(group.date, 'long')) : t.tasks.noDate}</h2>
            <ul className="task-list">{group.tasks.map((task) => <TaskRow key={task.id} task={task} />)}</ul>
          </section>
        ))
      ) : (
        <ul className="task-list boxed">{list.map((task) => <TaskRow key={task.id} task={task} />)}</ul>
      )}
    </>
  )
}
