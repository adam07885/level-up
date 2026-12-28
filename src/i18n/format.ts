/** Locale-aware dates and durations. Dates are formatted in UTC so they never shift. */
import { addDays, toUTC, type ISODate } from '../shared/dates'
import type { Language } from '../shared/schema'

const LOCALES: Record<Language, string> = { fr: 'fr-FR', en: 'en-GB' }

const STYLES = {
  full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  medium: { weekday: 'short', day: 'numeric', month: 'short' },
  short: { day: 'numeric', month: 'short' },
  numeric: { day: '2-digit', month: '2-digit', year: 'numeric' },
  monthYear: { month: 'long', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

export type DateStyle = keyof typeof STYLES

export const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

export function makeFormat(language: Language) {
  const locale = LOCALES[language]
  const cache = new Map<string, Intl.DateTimeFormat>()
  const formatter = (key: string, options: Intl.DateTimeFormatOptions) => {
    let value = cache.get(key)
    if (!value) cache.set(key, (value = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })))
    return value
  }
  const date = (value: ISODate, style: DateStyle = 'medium') => formatter(style, STYLES[style]).format(toUTC(value))
  // 2024-01-01 was a Monday, which makes weekday 1 = Monday.
  const weekday = (n: number, width: 'long' | 'short' | 'narrow' = 'long') =>
    capitalize(formatter(`wd-${width}`, { weekday: width }).format(toUTC(addDays('2024-01-01', n - 1))))
  const duration = (minutes: number) => {
    const total = Math.round(minutes)
    const hours = Math.floor(total / 60)
    const rest = total % 60
    if (!hours) return `${rest} min`
    return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`
  }
  const number = (value: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)
  const dateTime = (stamp: string) => {
    const value = new Date(stamp)
    return Number.isNaN(value.getTime())
      ? stamp
      : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(value)
  }
  return { locale, date, weekday, duration, number, dateTime }
}

export type Format = ReturnType<typeof makeFormat>
