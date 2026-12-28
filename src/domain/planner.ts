/**
 * Weekly planning generator. It is deterministic (same input, same proposal) and pure:
 * it never writes anything. `applyPlan` and `undoPlan` return change sets.
 *
 * Order of work:
 *  1. block everything that is fixed (sleep margins, school, commutes, activities, meals);
 *  2. keep the sessions the user already has (or pinned in the proposal);
 *  3. place study sessions, nearest deadline first, spread over the least loaded days;
 *  4. place workouts in what is left, never two days in a row;
 *  5. report everything that did not fit, with the reason.
 */
import { addDays, dateRange, diffDays, minToTime, timeToMin, weekdayOf, type ISODate, type TimeStr } from '../shared/dates'
import type { CalendarEvent, Dataset, Plan, Priority, Task, WorkoutFocus } from '../shared/schema'
import type { ChangeSet } from './changes'
import { findConflicts, type Conflict } from './conflicts'
import { expandEvents, isSchoolKind, type Occurrence } from './recurrence'
import { awakeWindow, itemsFromOccurrences, type TimelineItem } from './timeline'

export const DEFAULT_ESTIMATE_MIN = 30
export const MIN_SESSION_MIN = 15
/** Margin left around fixed commitments so nothing is scheduled back to back. */
const MARGIN_MIN = 10
/** A workout must end at least this long before bedtime. */
const SPORT_BEFORE_BED_MIN = 120
/** At least two days without any sport in each planned week. */
const MAX_SPORT_DAYS = 5
const HORIZON_DAYS = 7
const SLOT_STEP = 5

export type PlanMode = 'unplanned' | 'replace'

export type PlanRequest = {
  startDate: ISODate
  today: ISODate
  now: TimeStr
  includeSport: boolean
  /** 'unplanned' keeps every existing session; 'replace' may redo untouched generated ones. */
  mode: PlanMode
  /** 0, 1, 2…: asks for a different arrangement. */
  variant: number
  /** Sessions the user edited in the proposal: kept exactly as they are. */
  pinned?: ProposedSession[]
}

export type ProposedSession = {
  key: string
  type: 'study' | 'workout'
  title: string
  taskId: string | null
  workoutId: string | null
  date: ISODate
  start: TimeStr
  end: TimeStr
  minutes: number
  change: 'new' | 'moved' | 'unchanged'
  /** Id of the existing event this session keeps unchanged. */
  existingId?: string
  previous?: { date: ISODate; start: TimeStr }
  pinned?: boolean
}

export type UnplacedReason =
  | 'no_slot_before_deadline' | 'week_full' | 'no_long_slot' | 'daily_limit' | 'sport_recovery' | 'sport_no_slot'

export type Unplaced = {
  type: 'study' | 'workout'
  taskId: string | null
  title: string
  minutes: number
  dueDate: ISODate | null
  reason: UnplacedReason
}

export type DayLoad = { date: ISODate; freeMin: number; plannedMin: number; studyMin: number }

export type PlanProposal = {
  request: PlanRequest
  endDate: ISODate
  sessions: ProposedSession[]
  unplaced: Unplaced[]
  conflicts: Conflict[]
  /** Existing generated sessions this proposal is allowed to replace. */
  replaceable: CalendarEvent[]
  /** Replaceable sessions with no counterpart in the proposal. */
  removed: CalendarEvent[]
  /** Existing sessions that stay exactly where they are. */
  kept: CalendarEvent[]
  days: DayLoad[]
  /** Tasks without an estimate: the default duration was assumed. */
  assumedEstimateTaskIds: string[]
  overloaded: boolean
}

type Interval = [number, number]

type DayState = {
  date: ISODate
  window: Interval
  sportEnd: number
  busy: Interval[]
  freeMin: number
  plannedMin: number
  plannedLimit: number
  studyMin: number
  studyCap: number
  taskCount: Map<string, number>
}

export function freeIntervals(window: Interval, busy: Interval[]): Interval[] {
  const result: Interval[] = []
  let cursor = window[0]
  for (const [from, to] of [...busy].sort((a, b) => a[0] - b[0])) {
    if (to <= cursor) continue
    if (from >= window[1]) break
    if (from > cursor) result.push([cursor, from])
    cursor = to
  }
  if (cursor < window[1]) result.push([cursor, window[1]])
  return result
}

const totalLength = (intervals: Interval[]) => intervals.reduce((sum, [a, b]) => sum + b - a, 0)
const isSession = (event: CalendarEvent) => event.kind === 'study' || event.kind === 'workout'
const isActiveSession = (event: CalendarEvent) => isSession(event) && event.sessionStatus !== 'skipped'
const isSportEvent = (event: CalendarEvent) => (event.kind === 'workout' || event.isSport) && event.sessionStatus !== 'skipped'
const durationOf = (event: CalendarEvent) => timeToMin(event.end) - timeToMin(event.start)

export function plannedMinutesForTask(data: Dataset, taskId: string, fromDate: ISODate, ignore: Set<string> = new Set()): number {
  return data.events
    .filter((e) => e.taskId === taskId && e.kind === 'study' && e.sessionStatus === 'planned' && e.date >= fromDate && !ignore.has(e.id))
    .reduce((sum, e) => sum + durationOf(e), 0)
}

export function loggedMinutesForTask(data: Dataset, taskId: string): number {
  return data.studyLogs.filter((l) => l.taskId === taskId).reduce((sum, l) => sum + l.minutes, 0)
}

export const isOpenTask = (task: Task) => task.status !== 'done' && task.status !== 'cancelled'

function replaceableSessions(data: Dataset, request: PlanRequest, endDate: ISODate): CalendarEvent[] {
  if (request.mode !== 'replace') return []
  return data.events.filter(
    (e) =>
      isSession(e) && e.origin === 'generator' && !e.manuallyEdited && !e.recurrence && e.sessionStatus === 'planned' &&
      e.date >= request.startDate && e.date <= endDate &&
      (e.date > request.today || (e.date === request.today && e.start >= request.now)),
  )
}

function buildDay(data: Dataset, request: PlanRequest, date: ISODate, items: TimelineItem[]): DayState {
  const { study } = data.settings
  const awake = awakeWindow(data, date)
  let from = awake.from + study.afterWakeMin
  const to = awake.to - study.beforeBedMin
  if (date === request.today) from = Math.max(from, Math.ceil((timeToMin(request.now) + 10) / SLOT_STEP) * SLOT_STEP)
  if (date < request.today) from = to

  const busy: Interval[] = study.mealWindows.map((m) => [timeToMin(m.start), timeToMin(m.end)])
  const active = items.filter((i) => i.event.sessionStatus !== 'skipped')
  const school = active.filter((i) => isSchoolKind(i.event))
  if (school.length) {
    const spanStart = Math.min(...school.map((i) => i.start))
    const spanEnd = Math.max(...school.map((i) => i.end))
    const leaving = Math.max(spanEnd, ...school.filter((i) => i.type === 'commute').map((i) => i.end))
    busy.push([study.studyBeforeSchool ? spanStart - MARGIN_MIN : 0, leaving + study.afterSchoolRestMin])
  }
  const fixed: Interval[] = []
  for (const item of active) {
    const margin = isSession(item.event) ? study.breakMin : item.type === 'break' || item.type === 'meal' ? 0 : MARGIN_MIN
    const interval: Interval = [item.start - margin, item.end + margin]
    busy.push(interval)
    if (!isSession(item.event)) fixed.push(interval)
  }

  const window: Interval = [from, Math.max(from, to)]
  // Free time is measured before any work session, so the reserve is a share of real leisure time.
  const baseBusy: Interval[] = [...busy.slice(0, study.mealWindows.length + (school.length ? 1 : 0)), ...fixed]
  const freeMin = totalLength(freeIntervals(window, baseBusy))

  const sessions = active.filter((i) => i.type !== 'commute' && isSession(i.event))
  const plannedMin = sessions.reduce((sum, i) => sum + i.end - i.start, 0)
  const loggedToday = data.studyLogs.filter((l) => l.date === date && !l.eventId).reduce((sum, l) => sum + l.minutes, 0)
  const studyMin = sessions.filter((i) => i.type === 'study').reduce((sum, i) => sum + i.end - i.start, 0) + loggedToday

  const override = data.dayOverrides.find((o) => o.id === date)
  const noStudy = override?.noStudy || study.noStudyDays.includes(weekdayOf(date))

  const taskCount = new Map<string, number>()
  for (const s of sessions) if (s.event.taskId) taskCount.set(s.event.taskId, (taskCount.get(s.event.taskId) ?? 0) + 1)

  return {
    date,
    window,
    sportEnd: Math.min(window[1], awake.to - Math.max(SPORT_BEFORE_BED_MIN, study.beforeBedMin)),
    busy,
    freeMin,
    plannedMin,
    plannedLimit: Math.floor((freeMin * (100 - study.freeReservePct)) / 100),
    studyMin,
    studyCap: noStudy ? 0 : school.length ? study.maxSchoolDayMin : study.maxFreeDayMin,
    taskCount,
  }
}

/** Finds a free start time for `length` minutes. The variant decides which end of the day is preferred. */
function findStart(day: DayState, length: number, variant: number, latestEnd: number, preferred?: number): number | null {
  const slots: Interval[] = freeIntervals([day.window[0], Math.min(day.window[1], latestEnd)], day.busy)
    .map(([a, b]): Interval => [Math.ceil(a / SLOT_STEP) * SLOT_STEP, b])
    .filter(([a, b]) => b - a >= length)
  if (!slots.length) return null
  if (preferred !== undefined && slots.some(([a, b]) => preferred >= a && preferred + length <= b)) return preferred
  if (variant % 3 === 1) {
    const [a, b] = slots[slots.length - 1]!
    return Math.max(a, Math.floor((b - length) / SLOT_STEP) * SLOT_STEP)
  }
  if (variant % 3 === 2) {
    // Prefer a quarter of an hour of breathing room after the start of a free period.
    const [a, b] = slots[0]!
    return b - (a + 30) >= length ? a + 30 : a
  }
  return slots[0]![0]
}

function occupy(day: DayState, start: number, length: number, breakMin: number, type: 'study' | 'workout', taskId: string | null) {
  day.busy.push([start - breakMin, start + length + breakMin])
  day.plannedMin += length
  if (type === 'study') day.studyMin += length
  if (taskId) day.taskCount.set(taskId, (day.taskCount.get(taskId) ?? 0) + 1)
}

const PRIORITY_BOOST: Record<Priority, number> = { high: 1.5, normal: 0, low: -1.5 }

type Demand = {
  task: Task
  minutes: number
  earliest: ISODate
  lastDate: ISODate
  /** A real deadline falls inside the week: what does not fit must be reported as late. */
  bounded: boolean
  score: number
}

function buildDemands(data: Dataset, request: PlanRequest, endDate: ISODate, ignore: Set<string>, pinned: ProposedSession[]) {
  const demands: Demand[] = []
  const assumed: string[] = []
  for (const task of data.tasks) {
    if (!isOpenTask(task) || task.category === 'sport') continue
    const pinnedMin = pinned.filter((p) => p.taskId === task.id).reduce((sum, p) => sum + p.minutes, 0)
    let minutes =
      (task.estimatedMin ?? DEFAULT_ESTIMATE_MIN) -
      loggedMinutesForTask(data, task.id) -
      plannedMinutesForTask(data, task.id, request.today, ignore) -
      pinnedMin
    if (minutes <= 0) continue
    // A day chosen after this period, or a deadline before it, belongs to another week.
    if (task.preferredDate && task.preferredDate > endDate && (!task.dueDate || task.dueDate > endDate)) continue
    if (task.dueDate && task.dueDate >= request.today && task.dueDate < request.startDate) continue

    const due = task.dueDate
    let lastDate = endDate
    let bounded = false
    if (due && due >= request.today) {
      // Without a time, homework should be ready the evening before it is due.
      const latest = task.dueTime || due === request.today ? due : addDays(due, -1)
      if (latest <= endDate) {
        lastDate = latest
        bounded = true
      } else {
        const daysUntilDue = Math.max(1, diffDays(request.startDate, due))
        if (daysUntilDue > HORIZON_DAYS && task.splittable) {
          const share = Math.ceil((minutes * HORIZON_DAYS) / daysUntilDue / MIN_SESSION_MIN) * MIN_SESSION_MIN
          minutes = Math.min(minutes, share)
        }
      }
    } else if (!due) {
      minutes = Math.min(minutes, data.settings.study.sessionMin)
    }

    const postponedTo = task.status === 'postponed' ? task.preferredDate : null
    const earliest = postponedTo && postponedTo > request.startDate ? postponedTo : request.startDate
    if (earliest > endDate) continue
    if (task.estimatedMin === null) assumed.push(task.id)

    const urgency = due ? diffDays(request.today, due) : 30
    demands.push({ task, minutes: Math.max(minutes, MIN_SESSION_MIN), earliest, lastDate, bounded, score: urgency - PRIORITY_BOOST[task.priority] })
  }
  demands.sort((a, b) => a.score - b.score || b.minutes - a.minutes || a.task.id.localeCompare(b.task.id))
  return { demands, assumed }
}

export function splitIntoChunks(total: number, sessionMin: number): number[] {
  const chunks: number[] = []
  let rest = total
  while (rest > 0) {
    let chunk = Math.min(sessionMin, rest)
    if (rest - chunk > 0 && rest - chunk < MIN_SESSION_MIN) chunk = rest
    chunks.push(Math.max(chunk, MIN_SESSION_MIN))
    rest -= chunk
  }
  return chunks
}

function placeStudy(data: Dataset, request: PlanRequest, demand: Demand, days: DayState[], sessions: ProposedSession[]): Unplaced | null {
  const { study } = data.settings
  const { task } = demand
  const chunks = task.splittable ? splitIntoChunks(demand.minutes, study.sessionMin) : [demand.minutes]
  let missing = 0
  let reason: UnplacedReason = demand.bounded ? 'no_slot_before_deadline' : 'week_full'

  for (let index = 0; index < chunks.length; index++) {
    const length = chunks[index]!
    const candidates = days
      .map((day, dayIndex) => ({ day, dayIndex }))
      .filter(({ day }) => day.date >= demand.earliest && day.date <= demand.lastDate)
      .filter(({ day }) => day.studyMin + length <= day.studyCap && day.plannedMin + length <= day.plannedLimit)
      .map(({ day, dayIndex }) => {
        const load = day.plannedMin / Math.max(1, day.plannedLimit)
        const order = request.variant % 3 === 2 && !demand.bounded ? -0.05 : 0.08
        const sameTask = (day.taskCount.get(task.id) ?? 0) * 0.6
        const preferred = task.preferredDate === day.date ? -3 : 0
        return { day, score: load + dayIndex * order + sameTask + preferred }
      })
      .sort((a, b) => a.score - b.score || a.day.date.localeCompare(b.day.date))

    let placed = false
    for (const { day } of candidates) {
      const latestEnd = task.dueTime && day.date === task.dueDate ? timeToMin(task.dueTime) : 24 * 60
      const preferredTime = task.preferredTime && task.preferredDate === day.date ? timeToMin(task.preferredTime) : undefined
      const start = findStart(day, length, request.variant, latestEnd, preferredTime)
      if (start === null) continue
      occupy(day, start, length, study.breakMin, 'study', task.id)
      sessions.push({
        key: `study:${task.id}:${index}`, type: 'study', title: task.title, taskId: task.id, workoutId: null,
        date: day.date, start: minToTime(start), end: minToTime(start + length), minutes: length, change: 'new',
      })
      placed = true
      break
    }
    if (!placed) {
      missing += length
      if (!task.splittable) {
        const biggestCap = Math.max(0, ...days.map((d) => d.studyCap))
        reason = length > biggestCap ? 'daily_limit' : 'no_long_slot'
      }
    }
  }
  return missing
    ? { type: 'study', taskId: task.id, title: task.title, minutes: missing, dueDate: task.dueDate, reason }
    : null
}

export function workoutRotation(streetWorkout: boolean): WorkoutFocus[] {
  return ['general', 'mobility', 'legs', 'upper', streetWorkout ? 'street' : 'mobility']
}

/** All subsets of the eligible days with no two consecutive days, largest and best spread first. */
function chooseSportDays(eligible: ISODate[], wanted: number, variant: number): ISODate[] {
  let options: { days: ISODate[]; gap: number }[] = []
  for (let mask = 0; mask < 1 << eligible.length; mask++) {
    const days = eligible.filter((_, i) => mask & (1 << i))
    if (days.length > wanted) continue
    let gap = HORIZON_DAYS
    for (let i = 1; i < days.length; i++) gap = Math.min(gap, diffDays(days[i - 1]!, days[i]!))
    if (gap >= 2) options.push({ days, gap })
  }
  const size = Math.max(0, ...options.map((o) => o.days.length))
  options = options.filter((o) => o.days.length === size)
  options.sort((a, b) => b.gap - a.gap || a.days.join().localeCompare(b.days.join()))
  return options.length ? options[variant % options.length]!.days : []
}

function placeSport(
  data: Dataset, request: PlanRequest, days: DayState[], occurrences: Occurrence[],
  sessions: ProposedSession[], pinned: ProposedSession[],
): Unplaced | null {
  const { sport, study } = data.settings
  const endDate = days[days.length - 1]!.date
  const workoutDates = new Set<ISODate>([
    ...data.workoutLogs.map((l) => l.date),
    ...occurrences.filter((o) => o.event.kind === 'workout' && o.event.sessionStatus !== 'skipped').map((o) => o.date),
    ...pinned.filter((p) => p.type === 'workout').map((p) => p.date),
  ])
  const sportDates = new Set<ISODate>([
    ...workoutDates,
    ...occurrences.filter((o) => isSportEvent(o.event)).map((o) => o.date),
  ])
  const alreadyThisWeek = [...workoutDates].filter((d) => d >= request.startDate && d <= endDate).length
  const sportDaysThisWeek = [...sportDates].filter((d) => d >= request.startDate && d <= endDate).length
  const requested = sport.sessionsPerWeek - alreadyThisWeek
  const wanted = Math.min(requested, MAX_SPORT_DAYS - sportDaysThisWeek)
  if (requested <= 0) return null

  const length = sport.sessionMin
  const nearWorkout = (date: ISODate) => [-1, 0, 1].some((n) => workoutDates.has(addDays(date, n)))
  const restful = days.filter((d) => sport.availableDays.includes(weekdayOf(d.date)) && !sportDates.has(d.date) && !nearWorkout(d.date))
  const eligible = restful.filter(
    (d) => d.plannedMin + length <= d.plannedLimit && findStart(d, length, request.variant, d.sportEnd) !== null,
  )
  const chosen = wanted > 0 ? chooseSportDays(eligible.map((d) => d.date), wanted, request.variant) : []
  const rotation = workoutRotation(sport.streetWorkout)
  const done = data.workoutLogs.length + alreadyThisWeek
  chosen.forEach((date, index) => {
    const day = days.find((d) => d.date === date)!
    const start = findStart(day, length, request.variant, day.sportEnd)!
    occupy(day, start, length, study.breakMin, 'workout', null)
    const focus = rotation[(done + index) % rotation.length]!
    sessions.push({
      key: `workout:${index}`, type: 'workout', title: '', taskId: null, workoutId: `builtin:${focus}`,
      date, start: minToTime(start), end: minToTime(start + length), minutes: length, change: 'new',
    })
  })

  const missing = requested - chosen.length
  if (missing <= 0) return null
  const reason: UnplacedReason = restful.length > eligible.length && eligible.length <= chosen.length ? 'sport_no_slot' : 'sport_recovery'
  return { type: 'workout', taskId: null, title: '', minutes: missing * length, dueDate: null, reason }
}

/** Labels each proposed session against the sessions it would replace. */
function labelChanges(sessions: ProposedSession[], replaceable: CalendarEvent[]): CalendarEvent[] {
  const unmatched = [...replaceable]
  const same = (s: ProposedSession, e: CalendarEvent) => e.kind === s.type && (s.type === 'workout' || e.taskId === s.taskId)
  const take = (predicate: (e: CalendarEvent) => boolean) => {
    const index = unmatched.findIndex(predicate)
    return index < 0 ? undefined : unmatched.splice(index, 1)[0]
  }
  for (const s of sessions) {
    if (s.pinned) continue
    const exact = take((e) => same(s, e) && e.date === s.date && e.start === s.start && e.end === s.end)
    if (exact) {
      s.change = 'unchanged'
      s.existingId = exact.id
      s.workoutId = exact.workoutId
    }
  }
  for (const s of sessions) {
    if (s.pinned || s.change === 'unchanged') continue
    const moved = take((e) => same(s, e))
    if (moved) {
      s.change = 'moved'
      s.previous = { date: moved.date, start: moved.start }
    }
  }
  return unmatched
}

export function generatePlan(data: Dataset, request: PlanRequest): PlanProposal {
  const endDate = addDays(request.startDate, HORIZON_DAYS - 1)
  const replaceable = replaceableSessions(data, request, endDate)
  const ignore = new Set(replaceable.map((e) => e.id))
  const base: Dataset = { ...data, events: data.events.filter((e) => !ignore.has(e.id)) }
  const occurrences = expandEvents(base, request.startDate, endDate)
  const pinned = (request.pinned ?? []).filter((p) => p.date >= request.startDate && p.date <= endDate)

  const days = dateRange(request.startDate, endDate).map((date) =>
    buildDay(base, request, date, itemsFromOccurrences(base, date, occurrences)),
  )
  const sessions: ProposedSession[] = []
  for (const session of pinned) {
    const day = days.find((d) => d.date === session.date)!
    occupy(day, timeToMin(session.start), session.minutes, data.settings.study.breakMin, session.type, session.taskId)
    sessions.push(session)
  }

  const unplaced: Unplaced[] = []
  const { demands, assumed } = buildDemands(base, request, endDate, ignore, pinned)
  for (const demand of demands) {
    const missing = placeStudy(base, request, demand, days, sessions)
    if (missing) unplaced.push(missing)
  }
  if (request.includeSport) {
    const missing = placeSport(base, request, days, occurrences, sessions, pinned)
    if (missing) unplaced.push(missing)
  }

  // Unique keys even when a pinned session carries the same index as a new one.
  const seen = new Set(pinned.map((p) => p.key))
  for (const s of sessions) {
    if (s.pinned) continue
    let key = s.key
    for (let n = 1; seen.has(key); n++) key = `${s.key}+${n}`
    s.key = key
    seen.add(key)
  }

  const removed = labelChanges(sessions, replaceable)
  sessions.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))

  return {
    request,
    endDate,
    sessions,
    unplaced,
    conflicts: findConflicts(base, request.startDate, endDate),
    replaceable,
    removed,
    kept: base.events.filter((e) => isActiveSession(e) && e.date >= request.startDate && e.date <= endDate),
    days: days.map((d) => ({ date: d.date, freeMin: d.freeMin, plannedMin: d.plannedMin, studyMin: d.studyMin })),
    assumedEstimateTaskIds: assumed,
    overloaded: unplaced.some((u) => u.type === 'study'),
  }
}

export type ProposalProblem = { key: string; problem: 'sleep' | 'overlap' | 'past' }

/** Checks hand-edited sessions against the hard constraints before they can be applied. */
export function validateProposal(
  data: Dataset,
  sessions: ProposedSession[],
  ignoreIds: string[] = [],
  clock?: { today: ISODate; now: TimeStr },
): ProposalProblem[] {
  const ignore = new Set(ignoreIds)
  const base: Dataset = { ...data, events: data.events.filter((e) => !ignore.has(e.id)) }
  const problems: ProposalProblem[] = []
  for (const s of sessions) {
    if (s.change === 'unchanged') continue
    const start = timeToMin(s.start)
    const end = timeToMin(s.end)
    const awake = awakeWindow(base, s.date)
    const items = itemsFromOccurrences(base, s.date, expandEvents(base, s.date, s.date))
      .filter((i) => i.event.sessionStatus !== 'skipped')
    if (clock && (s.date < clock.today || (s.date === clock.today && s.start < clock.now))) {
      problems.push({ key: s.key, problem: 'past' })
    } else if (end <= start || start < awake.from || end > awake.to) {
      problems.push({ key: s.key, problem: 'sleep' })
    } else if (
      items.some((i) => start < i.end && i.start < end) ||
      sessions.some((o) => o.key !== s.key && o.date === s.date && start < timeToMin(o.end) && timeToMin(o.start) < end)
    ) {
      problems.push({ key: s.key, problem: 'overlap' })
    }
  }
  return problems
}

export function applyPlan(
  data: Dataset,
  proposal: PlanProposal,
  context: { planId: string; stamp: string; today: ISODate; newId: () => string },
): ChangeSet {
  const keptIds = new Set(proposal.sessions.map((s) => s.existingId).filter(Boolean))
  const replaced = proposal.replaceable.filter((e) => !keptIds.has(e.id))
  const added: CalendarEvent[] = proposal.sessions
    .filter((s) => s.change !== 'unchanged')
    .map((s) => ({
      id: context.newId(),
      kind: s.type,
      title: s.title,
      date: s.date,
      start: s.start,
      end: s.end,
      recurrence: null,
      exdates: [],
      subjectId: data.tasks.find((t) => t.id === s.taskId)?.subjectId ?? null,
      room: '',
      notes: '',
      commuteBeforeMin: 0,
      commuteAfterMin: 0,
      isSport: s.type === 'workout',
      origin: 'generator',
      seriesId: null,
      originalDate: null,
      taskId: s.taskId,
      workoutId: s.workoutId,
      planId: context.planId,
      manuallyEdited: s.pinned === true,
      sessionStatus: 'planned',
      demo: data.tasks.find((t) => t.id === s.taskId)?.demo ?? false,
      createdAt: context.stamp,
      updatedAt: context.stamp,
    }))
  const plan: Plan = {
    id: context.planId,
    startDate: proposal.request.startDate,
    appliedDate: context.today,
    appliedAt: context.stamp,
    undone: false,
    addedIds: added.map((e) => e.id),
    removed: replaced,
    unplacedCount: proposal.unplaced.length,
    demo: added.length > 0 && added.every((e) => e.demo),
  }
  return { put: { events: added, plans: [plan] }, remove: { events: replaced.map((e) => e.id) } }
}

/** The sessions created by a plan that the user has worked on since. */
export function touchedSessions(data: Dataset, planId: string): CalendarEvent[] {
  const plan = data.plans.find((p) => p.id === planId)
  if (!plan) return []
  const added = new Set(plan.addedIds)
  return data.events.filter((e) => added.has(e.id) && (e.sessionStatus !== 'planned' || e.updatedAt !== plan.appliedAt))
}

export function undoPlan(data: Dataset, planId: string): ChangeSet {
  const plan = data.plans.find((p) => p.id === planId)
  if (!plan || plan.undone) return {}
  const done = new Set(data.events.filter((e) => e.sessionStatus === 'done').map((e) => e.id))
  return {
    remove: { events: plan.addedIds.filter((id) => !done.has(id)) },
    put: { events: plan.removed, plans: [{ ...plan, undone: true }] },
  }
}
