/** How items are named and drawn, in one place so every screen agrees. */
import {
  Bus, ClipboardCheck, Coffee, Dumbbell, Flag, GraduationCap, NotebookPen, PencilLine, Repeat, Shapes, Sparkles,
  Star, Utensils, type LucideIcon,
} from 'lucide-react'
import { allWorkouts } from '../../content/exercises'
import type { CalendarEntry } from '../../domain/calendarEntries'
import type { TimelineItem } from '../../domain/timeline'
import type { Dictionary } from '../../i18n'
import { TASK_CATEGORIES, type CalendarEvent, type Dataset } from '../../shared/schema'

export type VisualKind = CalendarEntry['type']

export const KIND_ICONS: Record<VisualKind, LucideIcon> = {
  course: GraduationCap, school: GraduationCap, activity: Shapes, event: Star, study: PencilLine, workout: Dumbbell,
  break: Coffee, meal: Utensils, commute: Bus, deadline: Flag, exam: ClipboardCheck, habit: Repeat, journal: NotebookPen,
}

export const GeneratedIcon = Sparkles

/** CSS class that sets --kind to the colour of this kind. Always paired with an icon and a label. */
export function kindClass(kind: VisualKind): string {
  const map: Record<VisualKind, string> = {
    course: 'school', school: 'school', activity: 'activity', event: 'event', study: 'study', workout: 'workout',
    break: 'pause', meal: 'pause', commute: 'commute', deadline: 'study', exam: 'exam', habit: 'habit', journal: 'workout',
  }
  return `k-${map[kind]}`
}

export function kindLabel(t: Dictionary, kind: VisualKind): string {
  return kind === 'journal' ? t.calendar.journal : t.kinds[kind]
}

export function workoutName(t: Dictionary, data: Dataset, workoutId: string | null): string {
  return allWorkouts(data.workouts, data.settings.language).find((w) => w.id === workoutId)?.name ?? t.kinds.workout
}

export function eventTitle(t: Dictionary, data: Dataset, event: CalendarEvent): string {
  if (event.title.trim()) return event.title
  if (event.kind === 'school') return t.events.untitledSchool
  if (event.kind === 'workout') return workoutName(t, data, event.workoutId)
  const subject = data.subjects.find((s) => s.id === event.subjectId)?.name
  return subject ?? t.kinds[event.kind]
}

export function itemTitle(t: Dictionary, data: Dataset, item: TimelineItem): string {
  return item.type === 'commute' ? t.kinds.commute : eventTitle(t, data, item.event)
}

export function entryTitle(t: Dictionary, data: Dataset, entry: CalendarEntry): string {
  return entry.item ? itemTitle(t, data, entry.item) : entry.title
}

export function categoryLabel(t: Dictionary, data: Dataset, category: string): string {
  if ((TASK_CATEGORIES as readonly string[]).includes(category)) return t.categories[category as (typeof TASK_CATEGORIES)[number]]
  return data.categories.find((c) => c.id === category)?.name ?? t.categories.other
}

export function categoryOptions(t: Dictionary, data: Dataset) {
  return [
    ...TASK_CATEGORIES.map((value) => ({ value: value as string, label: t.categories[value] })),
    ...data.categories.map((c) => ({ value: c.id, label: c.name })),
  ]
}

export function subjectOptions(t: Dictionary, data: Dataset) {
  return [{ value: '', label: t.common.noSubject }, ...data.subjects.map((s) => ({ value: s.id, label: s.name }))]
}
