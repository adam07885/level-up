import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, diffDays, monthGrid, nowTime, parseDateInput, parseTimeInput,
  startOfWeek, todayISO, weekdayOf,
} from '../src/shared/dates'

describe('calendar arithmetic', () => {
  it('crosses months, years and both daylight saving changes without drifting', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(diffDays('2027-03-01', '2027-04-01')).toBe(31)
    expect(diffDays('2026-10-01', '2026-11-01')).toBe(31)
  })

  it('clamps month arithmetic to the end of the month', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15')
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15')
  })

  it('numbers weekdays from Monday = 1 and finds the start of the week', () => {
    expect(weekdayOf('2026-11-29')).toBe(7)
    expect(startOfWeek('2026-11-29', 1)).toBe('2026-11-23')
    expect(startOfWeek('2026-11-29', 7)).toBe('2026-11-29')
    expect(startOfWeek('2026-11-30', 1)).toBe('2026-11-30')
  })

  it('builds a six week month grid', () => {
    const grid = monthGrid('2027-02-10', 1)
    expect(grid).toHaveLength(42)
    expect(grid[0]).toBe('2027-02-01')
    expect(grid[41]).toBe('2027-03-14')
  })

  it('reads the local date and time, including just after midnight', () => {
    const lateEvening = new Date(2027, 2, 28, 0, 15)
    expect(todayISO(lateEvening)).toBe('2027-03-28')
    expect(nowTime(lateEvening)).toBe('00:15')
  })
})

describe('forgiving input parsing', () => {
  it.each([
    ['8', '08:00'], ['17', '17:00'], ['830', '08:30'], ['0830', '08:30'], ['8h', '08:00'],
    ['8h30', '08:30'], ['8:5', '08:05'], ['21.45', '21:45'], [' 7 h 15 ', '07:15'],
  ])('reads the time "%s" as %s', (input, expected) => {
    expect(parseTimeInput(input)).toBe(expected)
  })

  it.each(['', '24', '12:60', '8h75', 'abc', '12345'])('rejects the time "%s"', (input) => {
    expect(parseTimeInput(input)).toBeNull()
  })

  it('reads day-first dates and completes a missing year with the next occurrence', () => {
    expect(parseDateInput('05/12/2026', '2026-11-29')).toBe('2026-12-05')
    expect(parseDateInput('5-1-27', '2026-11-29')).toBe('2027-01-05')
    expect(parseDateInput('05/01', '2026-11-29')).toBe('2027-01-05')
    expect(parseDateInput('29/11', '2026-11-29')).toBe('2026-11-29')
    expect(parseDateInput('2026-12-05', '2026-11-29')).toBe('2026-12-05')
    expect(parseDateInput('31/02/2027', '2026-11-29')).toBeNull()
    expect(parseDateInput('hello', '2026-11-29')).toBeNull()
  })
})
