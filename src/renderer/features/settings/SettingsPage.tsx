import { Bell, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { buildDemoData, hasDemoData, removeDemoData } from '../../../domain/demo'
import { zCategory, type Settings } from '../../../shared/schema'
import { INVALID, NumberField, TimeField } from '../../components/fields'
import { Button, Checkbox, IconButton, PageHeader, Panel, Segmented, TextField } from '../../components/ui'
import { useStore } from '../../state/store'
import { DataSection } from './DataSection'
import { AppearanceForm, SportForm, StudyForm, useSettings } from './Preferences'

function Notifications() {
  const { data, info, t, toast } = useStore()
  const update = useSettings()
  const prefs = data.settings.notifications
  const set = (patch: Partial<Settings['notifications']>) => update((s) => ({ ...s, notifications: { ...s.notifications, ...patch } }))
  const toggle = (key: 'deadline' | 'task' | 'habit' | 'bedtime' | 'activity', label: string) => (
    <Checkbox checked={prefs[key]} disabled={!prefs.enabled} onChange={(v) => set({ [key]: v })} label={label} />
  )
  const time = (key: 'deadlineTime' | 'quietStart' | 'quietEnd', label: string) => (
    <TimeField label={label} value={prefs[key]} onChange={(v) => v && v !== INVALID && set({ [key]: v })} />
  )
  return (
    <div className="stack">
      {!info.notificationsSupported && <p className="callout callout-warn">{t.settings.notifUnsupported}</p>}
      <Checkbox checked={prefs.enabled} onChange={(enabled) => set({ enabled })} label={t.settings.notifEnable} hint={t.settings.notifLimit} />
      <fieldset className="group" disabled={!prefs.enabled}>
        <legend className="sr-only">{t.settings.notifications}</legend>
        <div className="stack">
          {toggle('deadline', t.settings.notifDeadline)}
          {toggle('task', t.settings.notifTask)}
          {toggle('habit', t.settings.notifHabit)}
          {toggle('bedtime', t.settings.notifBedtime)}
          {toggle('activity', t.settings.notifActivity)}
          <div className="field-row">
            {time('deadlineTime', t.settings.notifDeadlineTime)}
            <NumberField label={t.settings.notifLead} value={prefs.leadMin} min={0} max={120} step={5} onChange={(v) => set({ leadMin: v ?? 15 })} />
            <NumberField label={t.settings.notifBedtimeLead} value={prefs.bedtimeLeadMin} min={5} max={120} step={5} onChange={(v) => set({ bedtimeLeadMin: v ?? 30 })} />
          </div>
          <Checkbox checked={prefs.quietEnabled} onChange={(quietEnabled) => set({ quietEnabled })} label={t.settings.quiet} />
          {prefs.quietEnabled && <div className="field-row">{time('quietStart', t.settings.quietFrom)}{time('quietEnd', t.settings.quietTo)}</div>}
          <Checkbox checked={prefs.closeToTray} onChange={(closeToTray) => set({ closeToTray })} label={t.settings.tray} />
        </div>
      </fieldset>
      <div>
        <Button icon={Bell} onClick={async () => {
          const sent = info.notificationsSupported && (await window.levelup.testNotification())
          toast({ tone: sent ? 'info' : 'error', message: sent ? t.settings.testSent : t.settings.testFailed })
        }}>{t.settings.test}</Button>
      </div>
    </div>
  )
}

function Categories() {
  const { data, t, commit, confirm, newId, navigate } = useStore()
  const [name, setName] = useState('')
  const add = async () => {
    const parsed = zCategory.safeParse({ id: newId(), name })
    if (parsed.success && (await commit({ put: { categories: [parsed.data] } }, { message: t.toasts.saved }))) setName('')
  }
  return (
    <div className="stack">
      <div><Button onClick={() => navigate('school')}>{t.settings.subjectsLink}</Button></div>
      <h3>{t.settings.customCategories}</h3>
      <p className="muted">{t.settings.categoryHelp}</p>
      <ul className="plain-list rows">
        {data.categories.map((category) => (
          <li key={category.id}>
            <span>{category.name}</span>
            <IconButton icon={Trash2} label={`${t.common.delete} — ${category.name}`} onClick={async () => {
              if (!(await confirm(t.settings.deleteCategoryTitle, t.settings.deleteCategoryBody(category.name), t.common.delete))) return
              const tasks = data.tasks.filter((x) => x.category === category.id).map((x) => ({ ...x, category: 'other' }))
              await commit({ remove: { categories: [category.id] }, put: { tasks } }, { message: t.toasts.deleted, undo: true })
            }} />
          </li>
        ))}
      </ul>
      <form className="inline-add" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <TextField label={t.settings.categoryName} value={name} onChange={setName} maxLength={60} />
        <Button type="submit" icon={Plus} disabled={!name.trim()}>{t.settings.addCategory}</Button>
      </form>
    </div>
  )
}

function Demo() {
  const { data, t, today, commit, stamp } = useStore()
  const active = hasDemoData(data)
  return (
    <div className="stack">
      <p className="muted">{t.settings.demoHelp}</p>
      <div>
        {active
          ? <Button onClick={() => void commit(removeDemoData(data), { message: t.settings.demoRemoved })}>{t.settings.demoRemove}</Button>
          : <Button onClick={() => void commit(buildDemoData({ today, language: data.settings.language, stamp: stamp() }), { message: t.settings.demoLoaded })}>{t.settings.demoLoad}</Button>}
      </div>
    </div>
  )
}

export function SettingsPage() {
  const { data, info, t, fmt, navigate } = useStore()
  const update = useSettings()
  const sections = [
    ['appearance', t.settings.appearance], ['week', t.settings.week], ['planning', t.settings.planning], ['sport', t.settings.sport],
    ['notifications', t.settings.notifications], ['catalog', t.settings.catalog], ['demo', t.settings.demo], ['data', t.data.title], ['privacy', t.data.privacyTitle], ['about', t.settings.about],
  ] as const
  const jump = (id: string) => {
    const target = document.getElementById(`settings-${id}`)
    target?.scrollIntoView({ block: 'start' })
    target?.setAttribute('tabindex', '-1')
    target?.focus({ preventScroll: true })
  }
  return (
    <>
      <PageHeader title={t.settings.title} />
      <nav className="jump-nav" aria-label={t.settings.title}>
        {sections.map(([id, label]) => <button key={id} type="button" onClick={() => jump(id)}>{label}</button>)}
      </nav>
      <div className="settings">
        <Panel title={t.settings.appearance} id="settings-appearance">
          <AppearanceForm />
          <div className="stack">
            <Checkbox checked={data.settings.reducedMotion} onChange={(reducedMotion) => update((s) => ({ ...s, reducedMotion }))} label={t.settings.reducedMotion} />
            <Checkbox checked={data.settings.levelsEnabled} onChange={(levelsEnabled) => update((s) => ({ ...s, levelsEnabled }))} label={t.settings.levels} />
          </div>
        </Panel>
        <Panel title={t.settings.week} id="settings-week">
          <Segmented legend={t.settings.weekStart} value={String(data.settings.weekStartsOn)} onChange={(v) => update((s) => ({ ...s, weekStartsOn: v === '7' ? 7 : 1 }))} options={[{ value: '1', label: t.settings.monday }, { value: '7', label: t.settings.sunday }]} />
          <p className="muted">{t.settings.sleepHelp}</p>
          <table>
            <thead><tr><th scope="col">{t.common.date}</th><th scope="col">{t.school.wake}</th><th scope="col">{t.school.bed}</th></tr></thead>
            <tbody>
              {([1, 2, 3, 4, 5, 6, 7] as const).map((day) => {
                const setup = data.settings.week[String(day) as keyof Settings['week']]
                return <tr key={day}><th scope="row">{fmt.weekday(day)}</th><td>{setup.wake}</td><td>{setup.bed}</td></tr>
              })}
            </tbody>
          </table>
          <div className="chip-row">
            <Button onClick={() => navigate('school')}>{t.settings.editWeek}</Button>
            <Button variant="ghost" onClick={() => update((s) => ({ ...s, onboardingDone: false }))}>{t.settings.redoSetup}</Button>
          </div>
        </Panel>
        <Panel title={t.settings.planning} id="settings-planning"><StudyForm /></Panel>
        <Panel title={t.settings.sport} id="settings-sport"><SportForm /></Panel>
        <Panel title={t.settings.notifications} id="settings-notifications"><Notifications /></Panel>
        <Panel title={t.settings.catalog} id="settings-catalog"><Categories /></Panel>
        <Panel title={t.settings.demo} id="settings-demo"><Demo /></Panel>
        <DataSection />
        <Panel title={t.data.privacyTitle} id="settings-privacy">
          <ul>{t.data.privacy.map((point) => <li key={point}>{point}</li>)}</ul>
        </Panel>
        <Panel title={t.settings.about} id="settings-about">
          <p><strong>{info.productName}</strong> — {t.settings.version(info.version)}{info.packaged ? '' : ` (${t.settings.devBuild})`}</p>
        </Panel>
      </div>
    </>
  )
}
