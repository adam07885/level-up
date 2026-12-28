// Single source of truth for every persisted entity: zod validates, TypeScript types are inferred.
import { z } from 'zod'

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export const zDate = z.string().regex(DATE_RE).refine((s) => {
  const [y, m, d] = s.split('-').map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  return date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
}, 'invalid calendar date')
export const zTime = z.string().regex(TIME_RE)
const zId = z.string().min(1).max(200)
const zStamp = z.string().min(10).max(40)
const zTitle = z.string().trim().min(1).max(200)
const zText = z.string().max(20000).default('')
const zWeekday = z.number().int().min(1).max(7)
const zMinutes = (max: number) => z.number().int().min(0).max(max)
const zDemo = z.boolean().default(false)

export const zSubject = z.object({
  id: zId,
  name: zTitle,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  demo: zDemo,
})

export const zCategory = z.object({ id: zId, name: zTitle, demo: zDemo })

export const EVENT_KINDS = ['course', 'school', 'activity', 'event', 'study', 'workout', 'break', 'meal'] as const

export const zRecurrence = z.object({
  weekdays: z.array(zWeekday).min(1).max(7),
  intervalWeeks: z.number().int().min(1).max(8).default(1),
  until: zDate.nullable().default(null),
})

export const zEvent = z
  .object({
    id: zId,
    kind: z.enum(EVENT_KINDS),
    /** Empty for a plain school block: the interface shows a translated label. */
    title: z.string().max(200).default(''),
    date: zDate,
    start: zTime,
    end: zTime,
    recurrence: zRecurrence.nullable().default(null),
    exdates: z.array(zDate).default([]),
    subjectId: zId.nullable().default(null),
    room: z.string().max(80).default(''),
    notes: zText,
    commuteBeforeMin: zMinutes(240).default(0),
    commuteAfterMin: zMinutes(240).default(0),
    isSport: z.boolean().default(false),
    origin: z.enum(['manual', 'usual-week', 'generator']).default('manual'),
    /** Set on an occurrence that was edited on its own and detached from its series. */
    seriesId: zId.nullable().default(null),
    originalDate: zDate.nullable().default(null),
    taskId: zId.nullable().default(null),
    workoutId: zId.nullable().default(null),
    planId: zId.nullable().default(null),
    manuallyEdited: z.boolean().default(false),
    sessionStatus: z.enum(['planned', 'done', 'skipped']).nullable().default(null),
    demo: zDemo,
    createdAt: zStamp,
    updatedAt: zStamp,
  })
  .refine((e) => e.end > e.start, { message: 'end must be after start', path: ['end'] })

export const TASK_CATEGORIES = ['homework', 'revision', 'personal', 'sport', 'routine', 'other'] as const
export const TASK_STATUSES = ['todo', 'in_progress', 'done', 'postponed', 'cancelled'] as const
export const PRIORITIES = ['low', 'normal', 'high'] as const

export const zSubtask = z.object({ id: zId, title: zTitle, done: z.boolean() })

export const zTask = z.object({
  id: zId,
  title: zTitle,
  /** A built-in category key or the id of a custom category. */
  category: z.string().min(1).max(200),
  subjectId: zId.nullable().default(null),
  notes: zText,
  dueDate: zDate.nullable().default(null),
  dueTime: zTime.nullable().default(null),
  priority: z.enum(PRIORITIES).default('normal'),
  estimatedMin: z.number().int().min(5).max(1200).nullable().default(null),
  status: z.enum(TASK_STATUSES).default('todo'),
  subtasks: z.array(zSubtask).max(100).default([]),
  repeat: z
    .object({ freq: z.enum(['daily', 'weekly', 'monthly']), interval: z.number().int().min(1).max(12) })
    .nullable()
    .default(null),
  seriesId: zId.nullable().default(null),
  reminder: z.object({ date: zDate, time: zTime }).nullable().default(null),
  preferredDate: zDate.nullable().default(null),
  preferredTime: zTime.nullable().default(null),
  splittable: z.boolean().default(true),
  completedAt: zStamp.nullable().default(null),
  completedDate: zDate.nullable().default(null),
  history: z
    .array(z.object({ at: zStamp, action: z.enum(['created', 'completed', 'reopened', 'postponed', 'cancelled']) }))
    .max(200)
    .default([]),
  examId: zId.nullable().default(null),
  topicId: zId.nullable().default(null),
  demo: zDemo,
  createdAt: zStamp,
  updatedAt: zStamp,
})

export const zExam = z.object({
  id: zId,
  title: zTitle,
  subjectId: zId.nullable().default(null),
  date: zDate,
  time: zTime.nullable().default(null),
  notes: zText,
  topics: z.array(z.object({ id: zId, title: zTitle, reviewed: z.boolean() })).max(60).default([]),
  demo: zDemo,
  createdAt: zStamp,
  updatedAt: zStamp,
})

export const HABIT_CATEGORIES = ['school', 'routine', 'movement', 'wellbeing', 'other'] as const

export const zHabit = z.object({
  id: zId,
  title: zTitle,
  description: z.string().max(1000).default(''),
  category: z.enum(HABIT_CATEGORIES).default('routine'),
  frequency: z.enum(['daily', 'days', 'weekly']),
  days: z.array(zWeekday).max(7).default([]),
  timesPerWeek: z.number().int().min(1).max(7).default(3),
  reminderTime: zTime.nullable().default(null),
  active: z.boolean().default(true),
  showInCalendar: z.boolean().default(true),
  startDate: zDate,
  demo: zDemo,
  createdAt: zStamp,
  updatedAt: zStamp,
})

export const zHabitLog = z.object({
  /** Always `${habitId}_${date}`: one record per habit and day, by construction. */
  id: zId,
  habitId: zId,
  date: zDate,
  status: z.enum(['done', 'skipped']),
  demo: zDemo,
})

export const zExercise = z.object({
  id: zId,
  name: zTitle,
  explanation: z.string().max(1000).default(''),
  technique: z.string().max(1000).default(''),
  unit: z.enum(['reps', 'seconds']),
  min: z.number().int().min(1).max(300),
  max: z.number().int().min(1).max(300),
  level: z.union([z.literal(1), z.literal(2)]).default(1),
  easier: z.string().max(500).default(''),
  harder: z.string().max(500).default(''),
  restSec: z.number().int().min(15).max(300).default(60),
  needsSupport: z.boolean().default(false),
  demo: zDemo,
})

export const zWorkoutItem = z.object({
  exerciseId: zId,
  setsMin: z.number().int().min(1).max(5),
  setsMax: z.number().int().min(1).max(5),
  amountMin: z.number().int().min(1).max(300),
  amountMax: z.number().int().min(1).max(300),
})

export const WORKOUT_FOCUS = ['general', 'mobility', 'legs', 'upper', 'street', 'custom'] as const

export const zWorkout = z.object({
  id: zId,
  name: zTitle,
  description: z.string().max(1000).default(''),
  focus: z.enum(WORKOUT_FOCUS).default('custom'),
  durationMin: z.number().int().min(5).max(90),
  items: z.array(zWorkoutItem).min(1).max(20),
  demo: zDemo,
})

const zScale = z.number().int().min(1).max(5).nullable().default(null)

export const zWorkoutLog = z.object({
  id: zId,
  date: zDate,
  workoutId: zId.nullable().default(null),
  name: zTitle,
  items: z
    .array(
      z.object({
        exerciseId: zId.nullable().default(null),
        name: zTitle,
        sets: z.number().int().min(1).max(10).nullable().default(null),
        reps: z.number().int().min(1).max(100).nullable().default(null),
        seconds: z.number().int().min(1).max(900).nullable().default(null),
      }),
    )
    .max(30)
    .default([]),
  effort: zScale,
  energy: zScale,
  mood: zScale,
  notes: zText,
  status: z.enum(['completed', 'modified', 'interrupted']),
  durationMin: z.number().int().min(1).max(240).nullable().default(null),
  eventId: zId.nullable().default(null),
  demo: zDemo,
  createdAt: zStamp,
  updatedAt: zStamp,
})

export const NOTE_TYPES = ['quick', 'weekly', 'idea', 'success', 'improve', 'goal'] as const

export const zNote = z.object({
  id: zId,
  type: z.enum(NOTE_TYPES),
  title: z.string().max(200).default(''),
  body: zText,
  pinned: z.boolean().default(false),
  goalDone: z.boolean().default(false),
  date: zDate,
  demo: zDemo,
  createdAt: zStamp,
  updatedAt: zStamp,
})

export const zStudyLog = z.object({
  id: zId,
  date: zDate,
  minutes: z.number().int().min(1).max(480),
  taskId: zId.nullable().default(null),
  subjectId: zId.nullable().default(null),
  eventId: zId.nullable().default(null),
  demo: zDemo,
  createdAt: zStamp,
})

export const zPlan = z.object({
  id: zId,
  startDate: zDate,
  appliedDate: zDate,
  appliedAt: zStamp,
  undone: z.boolean().default(false),
  addedIds: z.array(zId),
  removed: z.array(zEvent),
  unplacedCount: z.number().int().min(0),
  demo: zDemo,
})

export const zHoliday = z
  .object({ id: zId, title: zTitle, start: zDate, end: zDate, demo: zDemo })
  .refine((h) => h.end >= h.start, { message: 'end must not be before start', path: ['end'] })

/** One-off adjustments for a single date; the usual week stays untouched. The id is the date. */
export const zDayOverride = z.object({
  id: zDate,
  wake: zTime.nullable().default(null),
  bed: zTime.nullable().default(null),
  noStudy: z.boolean().default(false),
  demo: zDemo,
})

export const zDaySetup = z.object({
  wake: zTime,
  bed: zTime,
  commuteToMin: zMinutes(240),
  commuteFromMin: zMinutes(240),
})

export const ACCENTS = ['orange', 'blue', 'green', 'violet', 'teal'] as const

export const zSettings = z.object({
  language: z.enum(['fr', 'en']),
  theme: z.enum(['light', 'dark', 'system']),
  accent: z.enum(ACCENTS),
  reducedMotion: z.boolean(),
  levelsEnabled: z.boolean(),
  onboardingDone: z.boolean(),
  weekStartsOn: z.union([z.literal(1), z.literal(7)]),
  week: z.object({
    '1': zDaySetup,
    '2': zDaySetup,
    '3': zDaySetup,
    '4': zDaySetup,
    '5': zDaySetup,
    '6': zDaySetup,
    '7': zDaySetup,
  }),
  study: z.object({
    sessionMin: z.number().int().min(15).max(90),
    breakMin: z.number().int().min(5).max(60),
    maxSchoolDayMin: z.number().int().min(0).max(240),
    maxFreeDayMin: z.number().int().min(0).max(360),
    /** Share of the free time the planner must leave untouched, in percent. */
    freeReservePct: z.number().int().min(25).max(90),
    afterSchoolRestMin: zMinutes(180),
    afterWakeMin: zMinutes(240),
    beforeBedMin: z.number().int().min(15).max(240),
    studyBeforeSchool: z.boolean(),
    noStudyDays: z.array(zWeekday).max(7),
    mealWindows: z.array(z.object({ start: zTime, end: zTime })).max(5),
  }),
  sport: z.object({
    availableDays: z.array(zWeekday).max(7),
    sessionsPerWeek: z.number().int().min(0).max(4),
    sessionMin: z.number().int().min(10).max(60),
    level: z.literal('beginner'),
    equipment: z.literal('none'),
    streetWorkout: z.boolean(),
  }),
  notifications: z.object({
    enabled: z.boolean(),
    deadline: z.boolean(),
    deadlineTime: zTime,
    task: z.boolean(),
    habit: z.boolean(),
    bedtime: z.boolean(),
    bedtimeLeadMin: z.number().int().min(5).max(120),
    activity: z.boolean(),
    leadMin: z.number().int().min(0).max(120),
    quietEnabled: z.boolean(),
    quietStart: zTime,
    quietEnd: zTime,
    closeToTray: z.boolean(),
  }),
})

export const zCollections = {
  subjects: zSubject,
  categories: zCategory,
  events: zEvent,
  tasks: zTask,
  exams: zExam,
  habits: zHabit,
  habitLogs: zHabitLog,
  exercises: zExercise,
  workouts: zWorkout,
  workoutLogs: zWorkoutLog,
  notes: zNote,
  studyLogs: zStudyLog,
  plans: zPlan,
  holidays: zHoliday,
  dayOverrides: zDayOverride,
} as const

export type CollectionName = keyof typeof zCollections
export const COLLECTION_NAMES = Object.keys(zCollections) as CollectionName[]

export type Entity<K extends CollectionName> = z.infer<(typeof zCollections)[K]>
export type Subject = Entity<'subjects'>
export type Category = Entity<'categories'>
export type CalendarEvent = Entity<'events'>
export type EventKind = CalendarEvent['kind']
export type Recurrence = z.infer<typeof zRecurrence>
export type Task = Entity<'tasks'>
export type TaskStatus = Task['status']
export type Priority = Task['priority']
export type Exam = Entity<'exams'>
export type Habit = Entity<'habits'>
export type HabitLog = Entity<'habitLogs'>
export type Exercise = Entity<'exercises'>
export type Workout = Entity<'workouts'>
export type WorkoutItem = z.infer<typeof zWorkoutItem>
export type WorkoutFocus = Workout['focus']
export type WorkoutLog = Entity<'workoutLogs'>
export type Note = Entity<'notes'>
export type NoteType = Note['type']
export type StudyLog = Entity<'studyLogs'>
export type Plan = Entity<'plans'>
export type Holiday = Entity<'holidays'>
export type DayOverride = Entity<'dayOverrides'>
export type DaySetup = z.infer<typeof zDaySetup>
export type Settings = z.infer<typeof zSettings>
export type Accent = Settings['accent']
export type Language = Settings['language']

export type Dataset = { settings: Settings } & { [K in CollectionName]: Entity<K>[] }
