/** Local SQLite storage (node:sqlite, built into Electron: no native module to compile). */
import { DatabaseSync } from 'node:sqlite'
import { defaultSettings, emptyDataset } from '../domain/defaults'
import type { ChangeSet } from '../domain/changes'
import {
  COLLECTION_NAMES, zCollections, zSettings, type CollectionName, type Dataset, type Language,
} from '../shared/schema'

const table = (name: string) => `CREATE TABLE "${name}" (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)));`

/**
 * Append-only list: never edit a published step, add a new one. `PRAGMA user_version`
 * records how many have run, so user data survives application updates.
 */
export const MIGRATIONS: string[] = [
  [
    'CREATE TABLE settings (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)));',
    ...[
      'subjects', 'categories', 'events', 'tasks', 'exams', 'habits', 'habitLogs', 'exercises',
      'workouts', 'workoutLogs', 'notes', 'studyLogs', 'plans', 'holidays', 'dayOverrides',
    ].map(table),
    'CREATE TABLE reminder_log (key TEXT PRIMARY KEY, date TEXT NOT NULL);',
  ].join('\n'),
]

export function migrate(db: DatabaseSync, migrations: string[] = MIGRATIONS): number[] {
  const version = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)
  if (version > migrations.length) {
    throw new Error(`This database was written by a newer version of the application (schema ${version}).`)
  }
  const applied: number[] = []
  for (let step = version; step < migrations.length; step++) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(migrations[step]!)
      db.exec(`PRAGMA user_version = ${step + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    applied.push(step + 1)
  }
  return applied
}

export class ValidationError extends Error {}

type Row = { id: string }

function validateChanges(input: unknown): ChangeSet {
  if (!input || typeof input !== 'object') throw new ValidationError('changes: expected an object')
  const { put = {}, remove = {}, settings, ...unknown } = input as ChangeSet & Record<string, unknown>
  if (Object.keys(unknown).length) throw new ValidationError(`changes: unknown keys ${Object.keys(unknown).join(', ')}`)
  const checked: Record<string, unknown[]> = {}
  const removals: Record<string, string[]> = {}
  for (const [name, rows] of Object.entries(put)) {
    if (!COLLECTION_NAMES.includes(name as CollectionName) || !Array.isArray(rows)) throw new ValidationError(`put.${name}: unknown collection`)
    checked[name] = rows.map((row, i) => {
      const parsed = zCollections[name as CollectionName].safeParse(row)
      if (parsed.success) return parsed.data
      const issue = parsed.error.issues[0]!
      throw new ValidationError(`${name}[${i}].${issue.path.join('.')}: ${issue.message}`)
    })
  }
  for (const [name, ids] of Object.entries(remove)) {
    if (!COLLECTION_NAMES.includes(name as CollectionName) || !Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
      throw new ValidationError(`remove.${name}: invalid`)
    }
    removals[name] = ids as string[]
  }
  let checkedSettings: Dataset['settings'] | undefined
  if (settings !== undefined) {
    const parsed = zSettings.safeParse(settings)
    if (!parsed.success) throw new ValidationError(`settings.${parsed.error.issues[0]!.path.join('.')}: ${parsed.error.issues[0]!.message}`)
    checkedSettings = parsed.data
  }
  return { put: checked, remove: removals, settings: checkedSettings } as ChangeSet
}

export class Store {
  private db: DatabaseSync
  /** Rows that could not be read. They stay untouched in the file. */
  unreadableRows = 0

  constructor(file: string, defaultLanguage: Language) {
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;')
    migrate(this.db)
    if (!this.db.prepare("SELECT 1 FROM settings WHERE id = 'main'").get()) this.writeSettings(defaultSettings(defaultLanguage))
  }

  read(): Dataset {
    this.unreadableRows = 0
    const data = emptyDataset('fr') as unknown as Record<string, unknown>
    const stored = this.db.prepare("SELECT data FROM settings WHERE id = 'main'").get() as { data: string }
    const settings = zSettings.safeParse(JSON.parse(stored.data))
    if (!settings.success) throw new Error('The stored settings cannot be read.')
    data.settings = settings.data
    for (const name of COLLECTION_NAMES) {
      const rows = this.db.prepare(`SELECT data FROM "${name}" ORDER BY rowid`).all() as { data: string }[]
      data[name] = rows.flatMap((row) => {
        const parsed = zCollections[name].safeParse(JSON.parse(row.data))
        if (!parsed.success) this.unreadableRows++
        return parsed.success ? [parsed.data] : []
      })
    }
    return data as unknown as Dataset
  }

  private writeSettings(settings: Dataset['settings']) {
    this.db
      .prepare("INSERT INTO settings (id, data) VALUES ('main', ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data")
      .run(JSON.stringify(settings))
  }

  private upsert(name: CollectionName, rows: Row[]) {
    const statement = this.db.prepare(`INSERT INTO "${name}" (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`)
    for (const row of rows) statement.run(row.id, JSON.stringify(row))
  }

  private transaction(work: () => void) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      work()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  /** Validates everything first, then writes in a single transaction. */
  commit(input: unknown) {
    const changes = validateChanges(input)
    this.transaction(() => {
      for (const [name, ids] of Object.entries(changes.remove ?? {})) {
        const statement = this.db.prepare(`DELETE FROM "${name}" WHERE id = ?`)
        for (const id of ids as string[]) statement.run(id)
      }
      for (const [name, rows] of Object.entries(changes.put ?? {})) this.upsert(name as CollectionName, rows as Row[])
      if (changes.settings) this.writeSettings(changes.settings)
    })
  }

  private clearTables() {
    for (const name of COLLECTION_NAMES) this.db.exec(`DELETE FROM "${name}"`)
    this.db.exec('DELETE FROM reminder_log')
  }

  replaceAll(data: Dataset) {
    this.transaction(() => {
      this.clearTables()
      for (const name of COLLECTION_NAMES) this.upsert(name, data[name] as Row[])
      this.writeSettings(zSettings.parse(data.settings))
    })
  }

  wipe(language: Language) {
    this.transaction(() => {
      this.clearTables()
      this.writeSettings(defaultSettings(language))
    })
    // Rewrite the file so deleted content does not linger in free pages or in the journal.
    this.db.exec('VACUUM')
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  }

  deliveredReminders(): Set<string> {
    return new Set((this.db.prepare('SELECT key FROM reminder_log').all() as { key: string }[]).map((r) => r.key))
  }

  markDelivered(keys: string[], date: string) {
    const statement = this.db.prepare('INSERT OR IGNORE INTO reminder_log (key, date) VALUES (?, ?)')
    for (const key of keys) statement.run(key, date)
  }

  pruneReminders(beforeDate: string) {
    this.db.prepare('DELETE FROM reminder_log WHERE date < ?').run(beforeDate)
  }

  /** A consistent, compact copy of the whole database. */
  copyTo(file: string) {
    this.db.prepare('VACUUM INTO ?').run(file)
  }

  close() {
    this.db.close()
  }
}
