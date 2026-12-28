import { describe, expect, it } from 'vitest'
import { clashesFor, findConflicts } from '../src/domain/conflicts'
import { editOccurrence, deleteOccurrence, expandEvents } from '../src/domain/recurrence'
import { dayItems, sleepFor } from '../src/domain/timeline'
import { dataset, event } from './helpers'

// 2026-11-30 is a Monday.
const monday = '2026-11-30'
const weekly = (patch = {}) =>
  event({
    id: 'maths', kind: 'course', title: 'Maths', date: monday, start: '08:00', end: '09:00',
    recurrence: { weekdays: [1, 3], intervalWeeks: 1, until: null }, ...patch,
  })

describe('recurrence', () => {
  it('repeats on the selected weekdays and honours excluded dates and the end date', () => {
    const data = dataset({ events: [weekly({ exdates: ['2026-12-02'], recurrence: { weekdays: [1, 3], intervalWeeks: 1, until: '2026-12-09' } })] })
    expect(expandEvents(data, monday, '2026-12-20').map((o) => o.date)).toEqual(['2026-11-30', '2026-12-07', '2026-12-09'])
  })

  it('supports an every-other-week rhythm, also across a daylight saving change', () => {
    const data = dataset({ events: [weekly({ date: '2027-03-15', recurrence: { weekdays: [1], intervalWeeks: 2, until: null } })] })
    expect(expandEvents(data, '2027-03-15', '2027-04-26').map((o) => o.date)).toEqual(['2027-03-15', '2027-03-29', '2027-04-12', '2027-04-26'])
  })

  it('hides lessons, but not activities, during holidays', () => {
    const data = dataset({
      events: [weekly(), event({ kind: 'activity', title: 'Piano', date: monday, start: '17:00', end: '18:00' })],
      holidays: [{ id: 'h', title: 'Vacances', start: monday, end: '2026-12-06', demo: false }],
    })
    expect(expandEvents(data, monday, monday).map((o) => o.event.title)).toEqual(['Piano'])
  })

  it('edits one occurrence without touching the rest of the series', () => {
    const data = dataset({ events: [weekly()] })
    const changes = editOccurrence(data.events[0]!, '2026-12-02', { start: '10:00', end: '11:00' }, 'new-id', '2026-11-29T00:00:00.000Z')
    const [series, single] = changes
    expect(series!.exdates).toEqual(['2026-12-02'])
    expect(series!.start).toBe('08:00')
    expect(single).toMatchObject({ id: 'new-id', date: '2026-12-02', start: '10:00', recurrence: null, seriesId: 'maths', originalDate: '2026-12-02', manuallyEdited: true })
  })

  it('removes a single occurrence by excluding its date', () => {
    expect(deleteOccurrence(weekly(), '2026-12-02', '2026-11-29T00:00:00.000Z').exdates).toEqual(['2026-12-02'])
  })
})

describe('day timeline', () => {
  it('wraps the school day, not each lesson, with the configured commute', () => {
    const data = dataset({
      events: [
        event({ kind: 'course', date: monday, start: '08:00', end: '09:00' }),
        event({ kind: 'course', date: monday, start: '14:00', end: '16:30' }),
      ],
    })
    data.settings.week['1'] = { wake: '07:00', bed: '22:00', commuteToMin: 20, commuteFromMin: 25 }
    const commutes = dayItems(data, monday).filter((i) => i.type === 'commute')
    expect(commutes.map((c) => [c.start, c.end])).toEqual([[460, 480], [990, 1015]])
  })

  it('adds the travel time of an activity around it', () => {
    const data = dataset({ events: [event({ kind: 'activity', date: monday, start: '17:00', end: '18:00', commuteBeforeMin: 15, commuteAfterMin: 10 })] })
    expect(dayItems(data, monday).map((i) => [i.type, i.start, i.end])).toEqual([['commute', 1005, 1020], ['activity', 1020, 1080], ['commute', 1080, 1090]])
  })

  it('lets a one-off day override replace the usual sleep times', () => {
    const data = dataset({ dayOverrides: [{ id: monday, wake: '09:00', bed: null, noStudy: false, demo: false }] })
    data.settings.week['1'] = { wake: '07:00', bed: '21:45', commuteToMin: 0, commuteFromMin: 0 }
    expect(sleepFor(data, monday)).toEqual({ wake: '09:00', bed: '21:45' })
  })
})

describe('conflicts', () => {
  it('reports overlapping commitments but not a lunch break inside a school block', () => {
    const data = dataset({
      events: [
        event({ id: 'school', kind: 'school', date: monday, start: '08:00', end: '16:00' }),
        event({ id: 'lunch', kind: 'meal', date: monday, start: '12:00', end: '13:00' }),
        event({ id: 'sport', kind: 'activity', date: monday, start: '15:30', end: '17:00' }),
      ],
    })
    const conflicts = findConflicts(data, monday, monday)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]).toMatchObject({ date: monday, type: 'overlap' })
    expect([conflicts[0]!.a.eventId, conflicts[0]!.b?.eventId].sort()).toEqual(['school', 'sport'])
  })

  it('reports a commitment during sleeping hours', () => {
    const data = dataset({ events: [event({ date: monday, start: '22:30', end: '23:00' })] })
    expect(findConflicts(data, monday, monday).map((c) => c.type)).toEqual(['sleep'])
  })
})

describe('warning before saving or moving', () => {
  const club = () => event({ id: 'club', kind: 'activity', title: 'Club', date: monday, start: '17:00', end: '18:00', recurrence: { weekdays: [1], intervalWeeks: 1, until: null } })

  it('lists what a new entry would overlap, on any of its coming occurrences', () => {
    const data = dataset({ events: [club()] })
    const candidate = event({ id: 'new', date: '2026-12-07', start: '17:30', end: '18:30' })
    const clashes = clashesFor(data, { put: { events: [candidate] } }, ['new'], '2026-11-29')
    expect(clashes.map((c) => [c.date, c.type, c.other?.eventId])).toEqual([['2026-12-07', 'overlap', 'club']])
  })

  it('stays silent when the entry fits', () => {
    const data = dataset({ events: [club()] })
    const candidate = event({ id: 'new', date: monday, start: '18:00', end: '19:00' })
    expect(clashesFor(data, { put: { events: [candidate] } }, ['new'], '2026-11-29')).toEqual([])
  })
})
