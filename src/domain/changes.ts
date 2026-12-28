import { COLLECTION_NAMES, type CollectionName, type Dataset, type Entity, type Settings } from '../shared/schema'

/** An atomic set of writes. The storage layer applies it in one transaction. */
export type ChangeSet = {
  put?: { [K in CollectionName]?: Entity<K>[] }
  remove?: { [K in CollectionName]?: string[] }
  settings?: Settings
}

type Row = { id: string }

export function applyChanges(data: Dataset, changes: ChangeSet): Dataset {
  const next: Dataset = { ...data }
  const target = next as unknown as Record<CollectionName, Row[]>
  for (const name of COLLECTION_NAMES) {
    const removed = new Set(changes.remove?.[name] ?? [])
    const puts = (changes.put?.[name] ?? []) as Row[]
    if (!removed.size && !puts.length) continue
    const pending = new Map(puts.map((row) => [row.id, row]))
    const rows: Row[] = []
    for (const row of target[name]) {
      if (removed.has(row.id) && !pending.has(row.id)) continue
      rows.push(pending.get(row.id) ?? row)
      pending.delete(row.id)
    }
    target[name] = [...rows, ...pending.values()]
  }
  if (changes.settings) next.settings = changes.settings
  return next
}

/** Computes the change set that brings the data back to its state before `changes`. */
export function invertChanges(before: Dataset, changes: ChangeSet): ChangeSet {
  const put: Record<string, Row[]> = {}
  const remove: Record<string, string[]> = {}
  for (const name of COLLECTION_NAMES) {
    const previous = new Map((before[name] as Row[]).map((row) => [row.id, row]))
    const touched = new Set([
      ...((changes.put?.[name] ?? []) as Row[]).map((row) => row.id),
      ...(changes.remove?.[name] ?? []),
    ])
    for (const id of touched) {
      const old = previous.get(id)
      if (old) (put[name] ??= []).push(old)
      else (remove[name] ??= []).push(id)
    }
  }
  return {
    put: put as ChangeSet['put'],
    remove: remove as ChangeSet['remove'],
    ...(changes.settings ? { settings: before.settings } : {}),
  }
}

export function mergeChanges(...sets: ChangeSet[]): ChangeSet {
  const merged: ChangeSet = { put: {}, remove: {} }
  const put = merged.put as Record<string, Row[]>
  const remove = merged.remove as Record<string, string[]>
  for (const set of sets) {
    for (const name of COLLECTION_NAMES) {
      const rows = set.put?.[name] as Row[] | undefined
      if (rows?.length) put[name] = [...(put[name] ?? []).filter((r) => !rows.some((x) => x.id === r.id)), ...rows]
      const ids = set.remove?.[name]
      if (ids?.length) remove[name] = [...new Set([...(remove[name] ?? []), ...ids])]
    }
    if (set.settings) merged.settings = set.settings
  }
  return merged
}
