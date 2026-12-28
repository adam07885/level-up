/**
 * All schedule data is stored as local "wall clock" values: a calendar date (YYYY-MM-DD)
 * and a time of day (HH:MM). Date arithmetic is done in UTC on date-only values, so
 * daylight saving changes and time zone changes can never shift a lesson or a deadline.
 */
export type ISODate = string
export type TimeStr = string

const pad = (n: number) => String(n).padStart(2, '0')

export function toUTC(date: ISODate): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d!))
}

export function fromUTC(value: Date): ISODate {
  return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`
}

export function todayISO(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function nowTime(now: Date = new Date()): TimeStr {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

export function addDays(date: ISODate, days: number): ISODate {
  const value = toUTC(date)
  value.setUTCDate(value.getUTCDate() + days)
  return fromUTC(value)
}

export function diffDays(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000)
}

export function addMonths(date: ISODate, months: number): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  const first = new Date(Date.UTC(y!, m! - 1 + months, 1))
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d!, lastDay))
  return fromUTC(first)
}

/** Monday = 1 … Sunday = 7. */
export function weekdayOf(date: ISODate): number {
  return ((toUTC(date).getUTCDay() + 6) % 7) + 1
}

export function startOfWeek(date: ISODate, weekStartsOn: 1 | 7 = 1): ISODate {
  return addDays(date, -((weekdayOf(date) - weekStartsOn + 7) % 7))
}

export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const dates: ISODate[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d)
  return dates
}

export function monthGrid(anyDayOfMonth: ISODate, weekStartsOn: 1 | 7 = 1): ISODate[] {
  const start = startOfWeek(`${anyDayOfMonth.slice(0, 7)}-01`, weekStartsOn)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

export function timeToMin(time: TimeStr): number {
  const [h, m] = time.split(':').map(Number)
  return h! * 60 + m!
}

export function minToTime(minutes: number): TimeStr {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)))
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`
}

/** Accepts "8", "830", "8h", "8h30", "8:30", "8.30". Returns null when unreadable. */
export function parseTimeInput(input: string): TimeStr | null {
  const text = input.replace(/\s+/g, '').toLowerCase()
  const match = /^(\d{1,2})(?:[h:.](\d{1,2})?)?$/.exec(text) ?? /^(\d{1,2})(\d{2})$/.exec(text)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2] ?? 0)
  if (hours > 23 || minutes > 59) return null
  return `${pad(hours)}:${pad(minutes)}`
}

function validDate(y: number, m: number, d: number): ISODate | null {
  const value = new Date(Date.UTC(y, m - 1, d))
  return value.getUTCFullYear() === y && value.getUTCMonth() === m - 1 && value.getUTCDate() === d
    ? fromUTC(value)
    : null
}

/** Day-first input (French and British order). Without a year, picks the next occurrence. */
export function parseDateInput(input: string, today: ISODate): ISODate | null {
  const text = input.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const match = /^(\d{1,2})[/\-. ](\d{1,2})(?:[/\-. ](\d{2}|\d{4}))?$/.exec(text)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  if (match[3]) {
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])
    return validDate(year, month, day)
  }
  const thisYear = Number(today.slice(0, 4))
  const candidate = validDate(thisYear, month, day)
  if (candidate && candidate >= today) return candidate
  return validDate(thisYear + 1, month, day)
}
