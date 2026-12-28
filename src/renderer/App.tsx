import {
  CalendarDays, CalendarRange, ChartColumn, ChevronsUp, Dumbbell, GraduationCap, House, ListChecks, NotebookPen, Repeat,
  Settings as SettingsIcon, type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { hasDemoData } from '../domain/demo'
import { dictionary } from '../i18n'
import type { AppInfo } from '../shared/api'
import type { Dataset } from '../shared/schema'
import { Button, QuestionDialog, Toasts } from './components/ui'
import { EditorHost } from './editors/EditorHost'
import { CalendarPage } from './features/calendar/CalendarPage'
import { HabitsPage } from './features/habits/HabitsPage'
import { HomePage } from './features/home/HomePage'
import { NotesPage } from './features/notes/NotesPage'
import { Onboarding } from './features/onboarding/Onboarding'
import { PlanningPage } from './features/planning/PlanningPage'
import { ProgressPage } from './features/progress/ProgressPage'
import { SchoolPage } from './features/school/SchoolPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { TasksPage } from './features/tasks/TasksPage'
import { TrainingPage } from './features/training/TrainingPage'
import { ROUTES, StoreProvider, useStore, type Route } from './state/store'

const ROUTE_ICONS: Record<Route, LucideIcon> = {
  home: House, planning: CalendarRange, calendar: CalendarDays, tasks: ListChecks, school: GraduationCap, training: Dumbbell,
  habits: Repeat, notes: NotebookPen, progress: ChartColumn, settings: SettingsIcon,
}

const PAGES: Record<Route, () => React.ReactNode> = {
  home: HomePage, planning: PlanningPage, calendar: CalendarPage, tasks: TasksPage, school: SchoolPage, training: TrainingPage,
  habits: HabitsPage, notes: NotesPage, progress: ProgressPage, settings: SettingsPage,
}

/** Mirrors language, theme, accent and motion settings onto the document. */
function useDocumentSettings() {
  const { data, info } = useStore()
  const { theme, accent, reducedMotion, language } = data.settings
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (query.matches ? 'dark' : 'light') : theme
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
    document.documentElement.dataset.motion = reducedMotion ? 'reduced' : 'full'
    document.documentElement.lang = language
    document.title = info.productName
  }, [accent, reducedMotion, language, info.productName])
}

function Shell() {
  const { data, info, route, navigate, t } = useStore()
  const main = useRef<HTMLElement>(null)
  const Page = PAGES[route]

  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [route])

  return (
    <div className="app">
      <a className="skip-link" href="#content" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>{t.nav.skip}</a>
      <nav className="sidebar" aria-label={t.nav.label}>
        <div className="brand">
          <ChevronsUp aria-hidden="true" size={24} />
          <span>{info.productName}</span>
        </div>
        <ul>
          {ROUTES.map((id) => {
            const Icon = ROUTE_ICONS[id]
            return (
              <li key={id}>
                <button type="button" className="nav-item" aria-current={route === id ? 'page' : undefined} aria-label={t.nav[id]} title={t.nav[id]} onClick={() => navigate(id)}>
                  <Icon aria-hidden="true" size={19} />
                  <span className="nav-label">{t.nav[id]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      <main className="main" id="content" ref={main} tabIndex={-1}>
        <div className="page">
          {info.unreadableRows > 0 && <p className="callout callout-warn" role="alert">{t.data.unreadable(info.unreadableRows)}</p>}
          {hasDemoData(data) && (
            <div className="demo-banner" role="status">
              <span>{t.settings.demoBanner}</span>
              <Button small variant="ghost" onClick={() => navigate('settings')}>{t.nav.settings}</Button>
            </div>
          )}
          <Page />
        </div>
      </main>
    </div>
  )
}

function Root() {
  const { data } = useStore()
  useDocumentSettings()
  return (
    <>
      {data.settings.onboardingDone ? <Shell /> : <Onboarding />}
      <EditorHost />
      <QuestionDialog />
      <Toasts />
    </>
  )
}

type Loaded = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Dataset; info: AppInfo }

export function App() {
  const [state, setState] = useState<Loaded>({ status: 'loading' })
  const fallback = dictionary(navigator.language.startsWith('fr') ? 'fr' : 'en')
  const load = async () => {
    setState({ status: 'loading' })
    try {
      const result = await window.levelup.load()
      setState(result.ok ? { status: 'ready', data: result.data, info: result.info } : { status: 'error', message: result.message })
    } catch (error) {
      setState({ status: 'error', message: String(error) })
    }
  }
  useEffect(() => {
    void load()
  }, [])

  if (state.status === 'loading') return <p className="splash" role="status">{fallback.common.loading}</p>
  if (state.status === 'error') {
    return (
      <div className="splash" role="alert">
        <p><strong>{fallback.errors.loadFailed}</strong></p>
        <p>{fallback.errors.technical(state.message)}</p>
        <Button variant="primary" onClick={() => void load()}>{fallback.common.retry}</Button>
      </div>
    )
  }
  return (
    <StoreProvider initial={state.data} info={state.info}>
      <Root />
    </StoreProvider>
  )
}
