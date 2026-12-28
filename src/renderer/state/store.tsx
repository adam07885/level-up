import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { applyChanges, invertChanges, type ChangeSet } from '../../domain/changes'
import { dictionary, reminderMessage, type Dictionary } from '../../i18n'
import { makeFormat, type Format } from '../../i18n/format'
import type { AppInfo } from '../../shared/api'
import { nowTime, todayISO, type ISODate, type TimeStr } from '../../shared/dates'
import type { CalendarEvent, Dataset, Habit, Note, Task, WorkoutLog } from '../../shared/schema'

export const ROUTES = ['home', 'planning', 'calendar', 'tasks', 'school', 'training', 'habits', 'notes', 'progress', 'settings'] as const
export type Route = (typeof ROUTES)[number]

export type EditorState =
  | { type: 'task'; id?: string; defaults?: Partial<Task> }
  | { type: 'postpone'; id: string }
  | { type: 'logTime'; id: string }
  | { type: 'event'; id?: string; occurrenceDate?: ISODate; defaults?: Partial<CalendarEvent> }
  | { type: 'dayOverride'; date: ISODate }
  | { type: 'exam'; id?: string }
  | { type: 'revision'; id: string }
  | { type: 'habit'; id?: string; defaults?: Partial<Habit> }
  | { type: 'note'; id?: string; defaults?: Partial<Note> }
  | { type: 'workoutLog'; id?: string; defaults?: Partial<WorkoutLog>; workoutId?: string }
  | { type: 'workout'; id?: string; copyOf?: string }
  | { type: 'exercise'; id?: string }
  | { type: 'generator'; startDate?: ISODate }
  | { type: 'weekTools'; targetStart: ISODate }

export type Toast = {
  id: number
  message: string
  tone: 'info' | 'error'
  /** Stays until dismissed, like errors: used for reminders. */
  sticky?: boolean
  action?: { label: string; run: () => void }
}

export type Question = {
  title: string
  body: string
  actions: { id: string; label: string; variant: 'primary' | 'secondary' | 'danger' }[]
}

export type CommitOptions = { message?: string; undo?: boolean; action?: Toast['action'] }

type Store = {
  data: Dataset
  /** Always the latest data, also from callbacks that outlive the screen that created them. */
  getData(): Dataset
  info: AppInfo
  today: ISODate
  now: TimeStr
  t: Dictionary
  fmt: Format
  route: Route
  navigate(route: Route): void
  commit(changes: ChangeSet, options?: CommitOptions): Promise<boolean>
  replaceData(data: Dataset): void
  toast(toast: Omit<Toast, 'id' | 'tone'> & { tone?: Toast['tone'] }): void
  toasts: Toast[]
  dismissToast(id: number): void
  /** Resolves with the chosen action id, or null when cancelled. */
  ask(question: Question): Promise<string | null>
  confirm(title: string, body: string, label: string, variant?: 'primary' | 'danger'): Promise<boolean>
  question: (Question & { resolve(id: string | null): void }) | null
  editor: EditorState | null
  openEditor(editor: EditorState): void
  closeEditor(): void
  newId(): string
  stamp(): string
}

const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('Store missing')
  return store
}

const routeFromHash = (): Route => {
  const value = window.location.hash.replace('#/', '') as Route
  return ROUTES.includes(value) ? value : 'home'
}

function useClock() {
  const [clock, setClock] = useState(() => ({ today: todayISO(), now: nowTime() }))
  useEffect(() => {
    const update = () =>
      setClock((previous) => {
        const next = { today: todayISO(), now: nowTime() }
        return next.today === previous.today && next.now === previous.now ? previous : next
      })
    const timer = window.setInterval(update, 15_000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return clock
}

export function StoreProvider({ initial, info, children }: { initial: Dataset; info: AppInfo; children: ReactNode }) {
  const [data, setData] = useState(initial)
  const dataRef = useRef(initial)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const [route, setRoute] = useState<Route>(routeFromHash)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [question, setQuestion] = useState<Store['question']>(null)
  const toastId = useRef(0)
  const clock = useClock()

  const language = data.settings.language
  const t = dictionary(language)
  const fmt = useMemo(() => makeFormat(language), [language])
  const tRef = useRef(t)
  tRef.current = t

  const replaceData = useCallback((next: Dataset) => {
    dataRef.current = next
    setData(next)
  }, [])

  const getData = useCallback(() => dataRef.current, [])
  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), [])
  const toast = useCallback<Store['toast']>((input) => {
    const id = ++toastId.current
    const tone = input.tone ?? 'info'
    const passing = (x: Toast) => x.tone === 'info' && !x.sticky
    // Errors and reminders stay until dismissed; confirmations leave on their own.
    setToasts((list) => {
      const next = [...list, { ...input, tone, id }]
      // Only older confirmations make room: an unread error or reminder is never pushed out.
      const surplus = new Set(next.filter(passing).slice(0, -3).map((x) => x.id))
      return next.filter((x) => !surplus.has(x.id))
    })
    if (tone === 'info' && !input.sticky) window.setTimeout(() => dismissToast(id), input.action ? 12_000 : 6_000)
  }, [dismissToast])

  const commit = useCallback<Store['commit']>((changes, options = {}) => {
    const run = async () => {
      const inverse = invertChanges(dataRef.current, changes)
      let failure: string | null = null
      try {
        const result = await window.levelup.commit(changes)
        if (!result.ok) failure = result.message
      } catch (error) {
        failure = String(error)
      }
      if (failure !== null) {
        toast({ tone: 'error', message: `${tRef.current.errors.saveFailed} ${tRef.current.errors.technical(failure)}` })
        return false
      }
      replaceData(applyChanges(dataRef.current, changes))
      if (options.message) {
        const action = options.undo
          ? { label: tRef.current.common.undo, run: () => void commit(inverse, { message: tRef.current.toasts.undone }) }
          : options.action
        toast({ message: options.message, action })
      }
      return true
    }
    const next = queue.current.then(run, run)
    queue.current = next
    return next
  }, [replaceData, toast])

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(
    () => window.levelup.onReminder((reminder) => {
      const message = reminderMessage(tRef.current, reminder)
      toast({ message: `${message.title} : ${message.body}`, sticky: true })
    }),
    [toast],
  )

  const navigate = useCallback((next: Route) => {
    window.location.hash = `/${next}`
    setRoute(next)
  }, [])

  const ask = useCallback<Store['ask']>(
    (input) =>
      new Promise((resolve) => {
        setQuestion({ ...input, resolve: (id) => { setQuestion(null); resolve(id) } })
      }),
    [],
  )
  const confirm = useCallback<Store['confirm']>(
    async (title, body, label, variant = 'danger') => (await ask({ title, body, actions: [{ id: 'yes', label, variant }] })) === 'yes',
    [ask],
  )

  const value: Store = {
    data, getData, info, today: clock.today, now: clock.now, t, fmt, route, navigate, commit, replaceData,
    toast, toasts, dismissToast, ask, confirm, question, editor,
    openEditor: setEditor,
    closeEditor: () => setEditor(null),
    newId: () => crypto.randomUUID(),
    stamp: () => new Date().toISOString(),
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
