/**
 * Points are recomputed from the recorded history, so rest days and busy weeks can never
 * remove any. Daily caps make sure that doing "more" than a reasonable day brings nothing:
 * in particular only one workout a day counts, whatever its length or effort.
 */
import { diffDays, startOfWeek, type ISODate } from '../shared/dates'
import type { Dataset } from '../shared/schema'

export const XP_RULES = [
  { id: 'task', xp: 10, cap: 5 },
  { id: 'study', xp: 5, cap: 4 },
  { id: 'habit', xp: 3, cap: 5 },
  { id: 'workout', xp: 15, cap: 1 },
  { id: 'plan', xp: 20, cap: 1 },
  { id: 'review', xp: 15, cap: 1 },
  { id: 'comeback', xp: 20, cap: 1 },
] as const

export type XpRuleId = (typeof XP_RULES)[number]['id']

export const STUDY_BLOCK_MIN = 25
export const COMEBACK_GAP_DAYS = 7

function tally(dates: ISODate[]): Map<ISODate, number> {
  const map = new Map<ISODate, number>()
  for (const date of dates) map.set(date, (map.get(date) ?? 0) + 1)
  return map
}

export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  let level = 1
  let needed = 80
  let into = xp
  while (into >= needed) {
    into -= needed
    needed += 20
    level++
  }
  return { level, into, needed }
}

export function computeXp(data: Dataset) {
  const taskDates = data.tasks.flatMap((t) => (t.status === 'done' && t.completedDate ? [t.completedDate] : []))
  const habitDates = data.habitLogs.filter((l) => l.status === 'done').map((l) => l.date)
  const workoutDates = data.workoutLogs.map((l) => l.date)
  const studyByDay = new Map<ISODate, number>()
  for (const log of data.studyLogs) studyByDay.set(log.date, (studyByDay.get(log.date) ?? 0) + log.minutes)

  const capped = (map: Map<ISODate, number>, cap: number) => [...map.values()].reduce((sum, n) => sum + Math.min(n, cap), 0)
  const cap = (id: XpRuleId) => XP_RULES.find((r) => r.id === id)!.cap

  const activeDays = [...new Set([...taskDates, ...habitDates, ...workoutDates, ...studyByDay.keys()])].sort()
  const comebacks = activeDays.filter((day, i) => i > 0 && diffDays(activeDays[i - 1]!, day) > COMEBACK_GAP_DAYS).length

  const counts: Record<XpRuleId, number> = {
    task: capped(tally(taskDates), cap('task')),
    study: capped(new Map([...studyByDay].map(([d, m]) => [d, Math.floor(m / STUDY_BLOCK_MIN)])), cap('study')),
    habit: capped(tally(habitDates), cap('habit')),
    workout: capped(tally(workoutDates), cap('workout')),
    plan: new Set(data.plans.filter((p) => !p.undone).map((p) => startOfWeek(p.appliedDate))).size,
    review: new Set(data.notes.filter((n) => n.type === 'weekly' && n.body.trim()).map((n) => startOfWeek(n.date))).size,
    comeback: comebacks,
  }
  const rules = XP_RULES.map((rule) => ({ ...rule, count: counts[rule.id], total: counts[rule.id] * rule.xp }))
    .map(({ total, ...rule }) => ({ ...rule, perUnit: rule.xp, xp: total }))
  const total = rules.reduce((sum, r) => sum + r.xp, 0)
  return { total, rules, ...levelFromXp(total) }
}
