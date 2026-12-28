import { RefreshCw, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import {
  applyPlan, DEFAULT_ESTIMATE_MIN, generatePlan, validateProposal, type PlanMode, type PlanProposal, type ProposedSession,
} from '../../../domain/planner'
import { minToTime, timeToMin, type ISODate } from '../../../shared/dates'
import { capitalize } from '../../../i18n/format'
import { DateField, INVALID, TimeField } from '../../components/fields'
import { Badge, Button, Checkbox, IconButton, Modal } from '../../components/ui'
import { useStore } from '../../state/store'
import { eventTitle, itemTitle, KIND_ICONS, kindClass, workoutName } from '../labels'
import { useUndoPlan } from './useUndoPlan'

export function GeneratorDialog({ startDate: initialStart }: { startDate?: ISODate }) {
  const store = useStore()
  const { data, t, fmt, today, now, commit, closeEditor, newId, stamp, navigate } = store
  const undo = useUndoPlan()
  const [startDate, setStartDate] = useState(initialStart && initialStart >= today ? initialStart : today)
  const [includeSport, setIncludeSport] = useState(data.settings.sport.sessionsPerWeek > 0)
  const [mode, setMode] = useState<PlanMode>('unplanned')
  const [proposal, setProposal] = useState<PlanProposal | null>(null)
  const [dateError, setDateError] = useState<string | null>(null)

  const build = (variant: number, pinned: ProposedSession[]) =>
    setProposal(generatePlan(data, { startDate, today, now, includeSport, mode, variant, pinned }))

  const preview = () => {
    if (!startDate || startDate === INVALID || startDate < today) return setDateError(t.validation.date)
    setDateError(null)
    build(0, [])
  }

  const name = (s: ProposedSession) => (s.type === 'workout' ? workoutName(t, data, s.workoutId) : s.title)
  const problems = proposal
    ? validateProposal(data, proposal.sessions.filter((s) => s.start !== INVALID && s.date !== INVALID), proposal.replaceable.map((e) => e.id), { today, now })
    : []
  const unreadable = proposal?.sessions.some((s) => s.start === INVALID || s.date === INVALID || !s.start || !s.date) ?? false
  const hasChanges = !!proposal && (proposal.sessions.some((s) => s.change !== 'unchanged') || proposal.removed.length > 0)

  const edit = (key: string, patch: { date?: string; start?: string }) => {
    setProposal((current) => {
      if (!current) return current
      return {
        ...current,
        sessions: current.sessions.map((s) => {
          if (s.key !== key) return s
          const next = { ...s, ...patch, pinned: true, change: s.change === 'unchanged' ? ('moved' as const) : s.change, existingId: undefined }
          if (next.start && next.start !== INVALID) next.end = minToTime(timeToMin(next.start) + next.minutes)
          return next
        }),
      }
    })
  }

  const removeSlot = (key: string) => {
    setProposal((current) => {
      if (!current) return current
      const gone = current.sessions.find((s) => s.key === key)
      const original = current.replaceable.find((e) => e.id === gone?.existingId)
      return { ...current, sessions: current.sessions.filter((s) => s.key !== key), removed: original ? [...current.removed, original] : current.removed }
    })
  }

  const accept = async () => {
    if (!proposal || problems.length || unreadable) return
    const planId = newId()
    const changes = applyPlan(data, proposal, { planId, stamp: stamp(), today, newId })
    const added = changes.put?.events?.length ?? 0
    const ok = await commit(changes, {
      message: t.generator.applied(added),
      action: { label: t.planning.undoLast, run: () => void undo(planId) },
    })
    if (ok) {
      closeEditor()
      navigate('planning')
    }
  }

  const dates = proposal ? [...new Set(proposal.sessions.map((s) => s.date))].sort() : []
  const studyMin = proposal?.sessions.filter((s) => s.type === 'study').reduce((n, s) => n + s.minutes, 0) ?? 0
  const workouts = proposal?.sessions.filter((s) => s.type === 'workout').length ?? 0
  const missedStudy = proposal?.unplaced.filter((u) => u.type === 'study') ?? []
  const missedSport = proposal?.unplaced.find((u) => u.type === 'workout')

  return (
    <Modal
      title={t.generator.title}
      size="large"
      onClose={closeEditor}
      footer={
        proposal ? (
          <>
            <Button variant="ghost" className="foot-start" onClick={() => setProposal(null)}>{t.generator.backToOptions}</Button>
            <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
            <Button icon={RefreshCw} onClick={() => build(proposal.request.variant + 1, proposal.sessions.filter((s) => s.pinned && s.start !== INVALID && s.date !== INVALID))}>{t.generator.regenerate}</Button>
            <Button variant="primary" disabled={!hasChanges || problems.length > 0 || unreadable} onClick={accept}>{t.generator.accept}</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
            <Button variant="primary" onClick={preview}>{t.generator.preview}</Button>
          </>
        )
      }
    >
      {!proposal ? (
        <div className="stack">
          <p>{t.generator.intro}</p>
          <DateField label={t.generator.startDate} value={startDate} onChange={setStartDate} error={dateError} />
          <Checkbox checked={includeSport} onChange={setIncludeSport} label={t.generator.includeSport} />
          <fieldset className="group radio-cards">
            <legend>{t.generator.modeLegend}</legend>
            {(['unplanned', 'replace'] as const).map((value) => (
              <label key={value} className={mode === value ? 'is-selected' : ''}>
                <input type="radio" name="plan-mode" checked={mode === value} onChange={() => setMode(value)} />
                <span>
                  <strong>{value === 'unplanned' ? t.generator.modeUnplanned : t.generator.modeReplace}</strong>
                  <span className="field-hint">{value === 'unplanned' ? t.generator.modeUnplannedHelp : t.generator.modeReplaceHelp}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>
      ) : (
        <div className="stack">
          <p className="strong" role="status">
            {proposal.sessions.length ? t.generator.summary(proposal.sessions.length, fmt.duration(studyMin), workouts) : t.generator.nothing}
          </p>
          {!proposal.sessions.length && !proposal.unplaced.length && <p className="muted">{t.generator.nothingHelp}</p>}
          {proposal.kept.length > 0 && <p className="muted">{t.generator.kept(proposal.kept.length)}</p>}

          {(missedStudy.length > 0 || missedSport) && (
            <section className="callout callout-warn" aria-label={t.generator.unplacedTitle}>
              <h3><TriangleAlert aria-hidden="true" size={16} /> {t.generator.unplacedTitle}</h3>
              <ul>
                {missedStudy.map((u) => (
                  <li key={u.taskId}><strong>{u.title}</strong> : {fmt.duration(u.minutes)}, {t.generator.reasons[u.reason]}{u.dueDate ? ` (${t.tasks.due(fmt.date(u.dueDate, 'short'))})` : ''}</li>
                ))}
                {missedSport && <li>{t.generator.sportMissing(Math.round(missedSport.minutes / data.settings.sport.sessionMin), t.generator.reasons[missedSport.reason])}</li>}
              </ul>
              {missedStudy.length > 0 && <p>{t.generator.advice}</p>}
            </section>
          )}

          {proposal.sessions.length > 0 && (
            <section>
              <h3>{t.generator.slots}</h3>
              <p className="field-hint">{t.generator.editHelp}</p>
              {dates.map((date) => {
                const load = proposal.days.find((d) => d.date === date)
                return (
                  <div key={date} className="proposal-day">
                    <h4>
                      {date && date !== INVALID ? capitalize(fmt.date(date, 'long')) : t.common.date}
                      {load && <span className="muted">{t.generator.free(fmt.duration(load.plannedMin), fmt.duration(load.freeMin))}</span>}
                    </h4>
                    {proposal.sessions.filter((s) => s.date === date).map((s) => {
                      const Icon = KIND_ICONS[s.type]
                      const problem = problems.find((p) => p.key === s.key)
                      return (
                        <div key={s.key} className={`proposal-row ${kindClass(s.type)}${problem ? ' has-problem' : ''}`}>
                          <div className="proposal-name">
                            <Icon aria-hidden="true" size={15} className="kind-icon" />
                            <span>{name(s)}</span>
                            <span className="muted">{fmt.duration(s.minutes)}, {s.start && s.start !== INVALID ? `${s.start} – ${s.end}` : ''}</span>
                            <Badge tone={s.change === 'unchanged' ? 'neutral' : 'accent'}>
                              {s.pinned ? t.generator.changeEdited : s.change === 'new' ? t.generator.changeNew : s.change === 'unchanged' ? t.generator.changeUnchanged
                                : t.generator.changeMoved(s.previous ? `${fmt.date(s.previous.date, 'short')} ${s.previous.start}` : '?')}
                            </Badge>
                          </div>
                          <DateField label={`${t.common.date} — ${name(s)}`} className="compact" value={s.date} onChange={(v) => edit(s.key, { date: v })} />
                          <TimeField label={t.common.start} className="compact" value={s.start} onChange={(v) => edit(s.key, { start: v })} />
                          <IconButton icon={Trash2} label={`${t.generator.removeSlot} — ${name(s)}`} onClick={() => removeSlot(s.key)} />
                          {problem && <p className="field-error" role="alert">{t.generator.problems[problem.problem]}</p>}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </section>
          )}
          {(problems.length > 0 || unreadable) && <p className="field-error" role="alert">{t.generator.fixFirst}</p>}

          {proposal.removed.length > 0 && (
            <section>
              <h3>{t.generator.removedTitle}</h3>
              <ul>
                {proposal.removed.map((e) => <li key={e.id}>{eventTitle(t, data, e)} — {fmt.date(e.date, 'medium')} {e.start}</li>)}
              </ul>
            </section>
          )}
          {proposal.conflicts.length > 0 && (
            <section>
              <h3>{t.generator.conflictsTitle}</h3>
              <ul>
                {proposal.conflicts.slice(0, 8).map((c) => (
                  <li key={c.id}>
                    {fmt.date(c.date, 'medium')} : {c.type === 'sleep' || !c.b ? t.planning.conflictSleep(itemTitle(t, data, c.a)) : t.planning.conflictOverlap(itemTitle(t, data, c.a), itemTitle(t, data, c.b))}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {proposal.assumedEstimateTaskIds.length > 0 && <p className="muted">{t.generator.assumed(proposal.assumedEstimateTaskIds.length, DEFAULT_ESTIMATE_MIN)}</p>}
        </div>
      )}
    </Modal>
  )
}
