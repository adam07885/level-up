/** Preference forms shared by the guided setup and the settings page. Changes save at once. */
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ACCENTS, zSettings, type Settings } from '../../../shared/schema'
import { INVALID, NumberField, TimeField } from '../../components/fields'
import { Button, Checkbox, IconButton, Segmented, WeekdayPicker } from '../../components/ui'
import { useStore } from '../../state/store'

export function useSettings() {
  const { getData, commit } = useStore()
  return (patch: (current: Settings) => Settings) => {
    const next = zSettings.safeParse(patch(getData().settings))
    // Unfinished input (an unreadable time, for instance) is shown on the field and not saved.
    if (next.success) void commit({ settings: next.data })
  }
}

export function AppearanceForm() {
  const { data, t } = useStore()
  const update = useSettings()
  const { settings } = data
  return (
    <div className="stack">
      <Segmented legend={t.settings.language} value={settings.language} onChange={(language) => update((s) => ({ ...s, language }))} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
      <Segmented legend={t.settings.theme} value={settings.theme} onChange={(theme) => update((s) => ({ ...s, theme }))} options={[
        { value: 'light', label: t.settings.themeLight }, { value: 'dark', label: t.settings.themeDark }, { value: 'system', label: t.settings.themeSystem },
      ]} />
      <fieldset className="accent-picker">
        <legend>{t.settings.accent}</legend>
        <div className="accent-row">
          {ACCENTS.map((accent) => (
            <label key={accent} className={settings.accent === accent ? 'is-selected' : ''} data-accent-sample={accent}>
              <input type="radio" name="accent" checked={settings.accent === accent} onChange={() => update((s) => ({ ...s, accent }))} />
              <span className="swatch" aria-hidden="true" />
              {t.settings.accents[accent]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

export function SportForm() {
  const { data, t } = useStore()
  const update = useSettings()
  const sport = data.settings.sport
  const set = (patch: Partial<Settings['sport']>) => update((s) => ({ ...s, sport: { ...s.sport, ...patch } }))
  return (
    <div className="stack">
      <WeekdayPicker legend={t.prefs.sportDays} value={sport.availableDays} onChange={(availableDays) => set({ availableDays })} />
      <div className="field-row">
        <NumberField label={t.prefs.sportFrequency} hint={t.prefs.sportFrequencyHelp} value={sport.sessionsPerWeek} min={0} max={4} onChange={(v) => set({ sessionsPerWeek: v ?? 0 })} />
        <NumberField label={t.prefs.sportDuration} value={sport.sessionMin} min={10} max={60} step={5} onChange={(v) => set({ sessionMin: v ?? 25 })} />
      </div>
      <dl className="facts">
        <div><dt>{t.prefs.level}</dt><dd>{t.prefs.beginner}</dd></div>
        <div><dt>{t.prefs.equipment}</dt><dd>{t.prefs.noEquipment}</dd></div>
      </dl>
      <Checkbox checked={sport.streetWorkout} onChange={(streetWorkout) => set({ streetWorkout })} label={t.prefs.street} />
    </div>
  )
}

type MealWindow = Settings['study']['mealWindows'][number]

function MealRow({ window, onChange, onRemove }: { window: MealWindow; onChange(next: MealWindow): void; onRemove(): void }) {
  const { t } = useStore()
  const [draft, setDraft] = useState(window)
  useEffect(() => setDraft(window), [window.start, window.end])
  const readable = [draft.start, draft.end].every((v) => v && v !== INVALID)
  const backwards = readable && draft.end <= draft.start
  const change = (patch: Partial<MealWindow>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    if (next.start && next.end && next.start !== INVALID && next.end !== INVALID && next.end > next.start) onChange(next)
  }
  return (
    <div className="field-row">
      <TimeField label={t.common.start} value={draft.start} onChange={(start) => change({ start })} />
      <TimeField label={t.common.end} value={draft.end} onChange={(end) => change({ end })} error={backwards ? t.validation.endAfterStart : null} />
      <IconButton icon={Trash2} label={`${t.common.remove} ${window.start} – ${window.end}`} onClick={onRemove} />
    </div>
  )
}

export function StudyForm({ short }: { short?: boolean }) {
  const { data, t } = useStore()
  const update = useSettings()
  const study = data.settings.study
  const set = (patch: Partial<Settings['study']>) => update((s) => ({ ...s, study: { ...s.study, ...patch } }))
  const number = (key: keyof Settings['study'], label: string, min: number, max: number, hint?: string) => (
    <NumberField label={label} hint={hint} value={study[key] as number} min={min} max={max} step={5} onChange={(v) => set({ [key]: v ?? min })} />
  )
  return (
    <div className="stack">
      <div className="field-row">
        {number('sessionMin', t.prefs.sessionLength, 15, 90)}
        {number('breakMin', t.prefs.breakLength, 5, 60)}
      </div>
      {!short && (
        <>
          <div className="field-row">
            {number('maxSchoolDayMin', t.prefs.maxSchoolDay, 0, 240)}
            {number('maxFreeDayMin', t.prefs.maxFreeDay, 0, 360)}
            {number('freeReservePct', t.prefs.reserve, 25, 90, t.prefs.reserveHelp)}
          </div>
          <div className="field-row">
            {number('afterSchoolRestMin', t.prefs.restAfterSchool, 0, 180)}
            {number('afterWakeMin', t.prefs.afterWake, 0, 240)}
            {number('beforeBedMin', t.prefs.beforeBed, 15, 240)}
          </div>
          <Checkbox checked={study.studyBeforeSchool} onChange={(studyBeforeSchool) => set({ studyBeforeSchool })} label={t.prefs.beforeSchool} />
          <WeekdayPicker legend={t.prefs.noStudyDays} value={study.noStudyDays} onChange={(noStudyDays) => set({ noStudyDays })} />
          <fieldset className="group">
            <legend>{t.prefs.meals}</legend>
            <p className="field-hint">{t.prefs.mealsHelp}</p>
            {study.mealWindows.map((window, index) => (
              <MealRow
                key={index}
                window={window}
                onChange={(next) => set({ mealWindows: study.mealWindows.map((w, i) => (i === index ? next : w)) })}
                onRemove={() => set({ mealWindows: study.mealWindows.filter((_, i) => i !== index) })}
              />
            ))}
            <Button small icon={Plus} disabled={study.mealWindows.length >= 5} onClick={() => set({ mealWindows: [...study.mealWindows, { start: '16:30', end: '17:00' }] })}>{t.prefs.addMeal}</Button>
          </fieldset>
        </>
      )}
    </div>
  )
}
