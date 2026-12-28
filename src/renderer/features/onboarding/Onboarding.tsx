/** Short guided setup. Every step can be skipped and everything stays editable later. */
import { CalendarRange, HardDrive, Pencil, Plus, Sparkles, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { buildDemoData } from '../../../domain/demo'
import { isSchoolKind } from '../../../domain/recurrence'
import { Button, IconButton } from '../../components/ui'
import { useStore } from '../../state/store'
import { AppearanceForm, SportForm, StudyForm } from '../settings/Preferences'
import { UsualWeekEditor } from '../school/UsualWeekEditor'

function Activities() {
  const { data, t, fmt, openEditor } = useStore()
  const activities = data.events.filter((e) => e.kind === 'activity')
  return (
    <div className="stack">
      <p>{t.onboarding.activitiesHelp}</p>
      {activities.length === 0 ? <p className="muted">{t.onboarding.noActivities}</p> : (
        <ul className="plain-list rows boxed">
          {activities.map((a) => (
            <li key={a.id}>
              <strong>{a.title}</strong>
              <span className="muted">{a.recurrence ? a.recurrence.weekdays.map((d) => fmt.weekday(d, 'short')).join(', ') : fmt.date(a.date, 'medium')} · {a.start} – {a.end}</span>
              <IconButton icon={Pencil} label={`${t.common.edit} — ${a.title}`} onClick={() => openEditor({ type: 'event', id: a.id, occurrenceDate: a.date })} />
            </li>
          ))}
        </ul>
      )}
      <div>
        <Button icon={Plus} onClick={() => openEditor({ type: 'event', defaults: { kind: 'activity', recurrence: { weekdays: [3], intervalWeeks: 1, until: null } } })}>{t.onboarding.addActivity}</Button>
      </div>
    </div>
  )
}

function Summary({ goTo }: { goTo(step: number): void }) {
  const { data, t, fmt } = useStore()
  const { settings } = data
  const schoolDays = [...new Set(data.events.filter((e) => isSchoolKind(e) && e.recurrence).flatMap((e) => e.recurrence!.weekdays))].sort()
  const activities = data.events.filter((e) => e.kind === 'activity')
  const rows: [string, string, number][] = [
    [t.settings.language, settings.language === 'fr' ? 'Français' : 'English', 1],
    [t.onboarding.summarySleep, `${settings.week['1'].wake} → ${settings.week['1'].bed}`, 2],
    [t.onboarding.summarySchool, schoolDays.length ? schoolDays.map((d) => fmt.weekday(d, 'short')).join(', ') : t.onboarding.noneEntered, 2],
    [t.onboarding.summaryActivities, activities.length ? activities.map((a) => a.title).join(', ') : t.onboarding.noneEntered, 3],
    [t.onboarding.summarySport, t.onboarding.summarySportValue(settings.sport.sessionsPerWeek, settings.sport.sessionMin), 4],
    [t.onboarding.summaryStudy, t.onboarding.summaryStudyValue(settings.study.sessionMin, settings.study.breakMin), 4],
  ]
  return (
    <dl className="summary">
      {rows.map(([label, value, step]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd><Button small variant="ghost" onClick={() => goTo(step)} aria-label={`${t.onboarding.editStep} — ${label}`}>{t.onboarding.editStep}</Button></dd>
        </div>
      ))}
    </dl>
  )
}

export function Onboarding() {
  const { data, info, t, today, commit, getData, navigate, openEditor, stamp } = useStore()
  const [step, setStep] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const total = t.onboarding.steps.length

  useEffect(() => {
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [step])

  const finish = async (plan: boolean) => {
    if (!(await commit({ settings: { ...getData().settings, onboardingDone: true } }))) return
    navigate(plan ? 'planning' : 'home')
    if (plan) openEditor({ type: 'generator' })
  }

  const title = step === 0 ? t.onboarding.welcomeTitle(info.productName) : t.onboarding.steps[step]!

  return (
    <main className="onboarding">
      <div className="onboarding-box">
        <ol className="stepper" aria-label={t.onboarding.stepOf(step + 1, total)}>
          {t.onboarding.steps.map((name, i) => (
            <li key={name} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}><span>{name}</span></li>
          ))}
        </ol>
        <p className="muted">{t.onboarding.stepOf(step + 1, total)}</p>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>

        {step === 0 && (
          <div className="stack">
            <p className="lead">{t.onboarding.welcomeIntro}</p>
            <ul className="welcome-points">
              <li><WandSparkles aria-hidden="true" size={18} />{t.onboarding.welcomeSuggest}</li>
              <li><HardDrive aria-hidden="true" size={18} />{t.onboarding.welcomeLocal}</li>
            </ul>
            <div className="field-row">
              <Button small aria-pressed={data.settings.language === 'fr'} variant={data.settings.language === 'fr' ? 'primary' : 'secondary'} onClick={() => void commit({ settings: { ...data.settings, language: 'fr' } })} lang="fr">Français</Button>
              <Button small aria-pressed={data.settings.language === 'en'} variant={data.settings.language === 'en' ? 'primary' : 'secondary'} onClick={() => void commit({ settings: { ...data.settings, language: 'en' } })} lang="en">English</Button>
            </div>
          </div>
        )}
        {step === 1 && <AppearanceForm />}
        {step === 2 && <><p>{t.onboarding.weekHelp}</p><UsualWeekEditor /></>}
        {step === 3 && <Activities />}
        {step === 4 && (
          <div className="stack">
            <h2>{t.prefs.sportTitle}</h2>
            <p className="callout callout-warn">{t.training.safety}</p>
            <SportForm />
            <h2>{t.prefs.studyTitle}</h2>
            <StudyForm short />
          </div>
        )}
        {step === 5 && (
          <div className="stack">
            <Summary goTo={setStep} />
            <div>
              <p className="muted">{t.onboarding.demoHelp}</p>
              <Button icon={Sparkles} disabled={data.tasks.some((x) => x.demo)} onClick={() => void commit(buildDemoData({ today, language: data.settings.language, stamp: stamp() }), { message: t.settings.demoLoaded })}>{t.onboarding.loadDemo}</Button>
            </div>
          </div>
        )}

        <footer className="onboarding-foot">
          {step === 0
            ? <Button variant="ghost" onClick={() => void finish(false)}>{t.onboarding.skipAll}</Button>
            : <Button variant="ghost" onClick={() => setStep(step - 1)}>{t.common.back}</Button>}
          <span className="spacer" />
          {step > 0 && step < total - 1 && <Button variant="ghost" onClick={() => setStep(step + 1)}>{t.onboarding.skipStep}</Button>}
          {step < total - 1
            ? <Button variant="primary" onClick={() => setStep(step + 1)}>{step === 0 ? t.onboarding.start : t.common.next}</Button>
            : <><Button onClick={() => void finish(false)}>{t.onboarding.finish}</Button><Button variant="primary" icon={CalendarRange} onClick={() => void finish(true)}>{t.onboarding.createPlan}</Button></>}
        </footer>
      </div>
    </main>
  )
}
