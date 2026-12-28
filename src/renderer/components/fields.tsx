/**
 * Date, time and number inputs that follow the application language. Native date and time
 * controls follow the browser locale instead, which would mix two languages on screen.
 */
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { addDays, addMonths, monthGrid, parseDateInput, parseTimeInput, startOfWeek } from '../../shared/dates'
import { capitalize } from '../../i18n/format'
import { useStore } from '../state/store'
import { Field, IconButton } from './ui'

/** Emitted when the typed text cannot be read, so a form never saves a stale value. */
export const INVALID = 'invalid'

type Props = {
  label: string
  value: string
  onChange(value: string): void
  hint?: string
  error?: string | null
  className?: string
}

function useTypedValue(value: string, display: (v: string) => string, parse: (text: string) => string | null, onChange: (v: string) => void) {
  const [text, setText] = useState(() => (value === INVALID ? '' : display(value)))
  const shown = useRef(value)
  useEffect(() => {
    if (value === shown.current) return
    shown.current = value
    if (value !== INVALID) setText(display(value))
  }, [value, display])
  const settle = () => {
    const trimmed = text.trim()
    const next = trimmed === '' ? '' : (parse(trimmed) ?? INVALID)
    if (next !== INVALID) setText(display(next))
    shown.current = next
    if (next !== value) onChange(next)
  }
  return {
    text,
    setText,
    settle,
    inputProps: {
      value: text,
      onChange: (e: { target: { value: string } }) => setText(e.target.value),
      onBlur: settle,
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Enter') settle()
      },
    },
  }
}

const sameText = (v: string) => v

export function TimeField({ label, value, onChange, error, hint, className = '' }: Props) {
  const { t } = useStore()
  const typed = useTypedValue(value, sameText, parseTimeInput, onChange)
  return (
    <Field label={label} hint={hint} error={value === INVALID ? t.validation.time : error} className={`field-time ${className}`}>
      {(aria) => <input {...aria} type="text" inputMode="numeric" placeholder={t.pickers.timePlaceholder} autoComplete="off" maxLength={8} {...typed.inputProps} />}
    </Field>
  )
}

export function DateField({ label, value, onChange, error, hint, className = '', clearable }: Props & { clearable?: boolean }) {
  const { t, fmt, today, data } = useStore()
  const display = useRef((v: string) => (v ? fmt.date(v, 'numeric') : ''))
  display.current = (v) => (v ? fmt.date(v, 'numeric') : '')
  const stableDisplay = useRef((v: string) => display.current(v)).current
  const typed = useTypedValue(value, stableDisplay, (text) => parseDateInput(text, today), onChange)
  useEffect(() => {
    if (value && value !== INVALID) typed.setText(stableDisplay(value))
  }, [fmt])

  const valid = value && value !== INVALID ? value : today
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(valid)
  const wrapper = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
  }, [open, cursor])

  const close = () => {
    setOpen(false)
    wrapper.current?.querySelector<HTMLButtonElement>('.date-toggle')?.focus()
  }
  const pick = (date: string) => {
    onChange(date)
    typed.setText(stableDisplay(date))
    close()
  }
  const onGridKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (step) {
      e.preventDefault()
      setCursor(addDays(cursor, step))
    }
  }
  const weekStart = startOfWeek(cursor, data.settings.weekStartsOn)

  return (
    <div
      className={`date-wrap ${className}`}
      ref={wrapper}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
      }}
      onBlur={(e) => {
        if (open && e.relatedTarget && !wrapper.current?.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <Field label={label} hint={hint} error={value === INVALID ? t.validation.date : error}>
        {(aria) => (
          <div className="date-input">
            <input {...aria} type="text" placeholder={t.pickers.datePlaceholder} autoComplete="off" maxLength={12} {...typed.inputProps} />
            {clearable && value && (
              <IconButton icon={X} label={t.pickers.clearDate} onClick={() => { onChange(''); typed.setText('') }} />
            )}
            <IconButton icon={CalendarDays} label={t.pickers.openCalendar} className="date-toggle" aria-expanded={open} onClick={() => { setCursor(valid); setOpen(!open) }} />
          </div>
        )}
      </Field>
      {open && (
        <div className="date-pop" role="group" aria-label={t.pickers.openCalendar}>
          <div className="date-pop-head">
            <IconButton icon={ChevronLeft} label={t.pickers.previousMonth} onClick={() => setCursor(addMonths(cursor, -1))} />
            <strong aria-live="polite">{capitalize(fmt.date(cursor, 'monthYear'))}</strong>
            <IconButton icon={ChevronRight} label={t.pickers.nextMonth} onClick={() => setCursor(addMonths(cursor, 1))} />
          </div>
          <div className="date-pop-grid" ref={grid} onKeyDown={onGridKey}>
            {Array.from({ length: 7 }, (_, i) => {
              const day = ((data.settings.weekStartsOn - 1 + i) % 7) + 1
              return <span key={day} className="date-pop-dow" aria-hidden="true">{fmt.weekday(day, 'narrow')}</span>
            })}
            {monthGrid(cursor, data.settings.weekStartsOn).map((date) => (
              <button
                key={date}
                type="button"
                className={[date.slice(0, 7) !== cursor.slice(0, 7) ? 'outside' : '', date === today ? 'is-today' : '', date === value ? 'is-selected' : '', date >= weekStart && date <= addDays(weekStart, 6) ? 'in-week' : ''].join(' ')}
                tabIndex={date === cursor ? 0 : -1}
                aria-label={fmt.date(date, 'full')}
                aria-pressed={date === value}
                onClick={() => pick(date)}
              >
                {Number(date.slice(8))}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function NumberField({ label, value, onChange, min, max, step = 1, hint, error, className = '', allowEmpty, strict }: {
  label: string
  value: number | null
  onChange(value: number | null): void
  min: number
  max: number
  step?: number
  hint?: string
  error?: string | null
  className?: string
  allowEmpty?: boolean
  /** In a form with a save button: report unreadable input as NaN so it cannot be saved. */
  strict?: boolean
}) {
  const { t } = useStore()
  const [text, setText] = useState(value === null ? '' : String(value))
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    if (value !== null && Number.isNaN(value)) return
    setText(value === null ? '' : String(value))
    setInvalid(false)
  }, [value])
  const settle = () => {
    if (text.trim() === '' && allowEmpty) {
      setInvalid(false)
      if (value !== null) onChange(null)
      return
    }
    const next = Number(text)
    if (text.trim() === '' || !Number.isInteger(next) || next < min || next > max) {
      setInvalid(true)
      if (strict) onChange(Number.NaN)
      return
    }
    setInvalid(false)
    if (next !== value) onChange(next)
  }
  return (
    <Field label={label} hint={hint} error={invalid ? t.validation.range(min, max) : error} className={`field-number ${className}`}>
      {(aria) => (
        <input {...aria} type="number" min={min} max={max} step={step} value={text} onChange={(e) => setText(e.target.value)} onBlur={settle} onKeyDown={(e) => e.key === 'Enter' && settle()} />
      )}
    </Field>
  )
}
