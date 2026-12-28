import type { ChangeSet } from '../../domain/changes'
import { clashesFor } from '../../domain/conflicts'
import { useStore } from '../state/store'
import { itemTitle } from './labels'

/** Nothing is ever placed over an existing commitment without asking first. */
export function useClashWarning() {
  const { data, t, fmt, today, confirm } = useStore()
  return async (changes: ChangeSet, eventIds: string[], confirmLabel = t.events.saveAnyway) => {
    const clashes = clashesFor(data, changes, eventIds, today)
    if (!clashes.length) return true
    const names = clashes.filter((c) => c.other).map((c) => `${itemTitle(t, data, c.other!)} (${fmt.date(c.date, 'short')})`)
    const body = [names.length ? t.events.overlapBody(names.slice(0, 4).join(', ')) : '', clashes.some((c) => c.type === 'sleep') ? t.events.sleepBody : '']
      .filter(Boolean)
      .join(' ')
    return confirm(t.events.overlapTitle, body, confirmLabel, 'primary')
  }
}
