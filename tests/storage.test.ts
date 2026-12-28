import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyChanges } from '../src/domain/changes'
import { buildDemoData } from '../src/domain/demo'
import { backupDatabase, listBackups } from '../src/main/backup'
import { MIGRATIONS, migrate, Store } from '../src/main/db'
import { buildExport, parseImport } from '../src/shared/transfer'
import { dataset, habit, task } from './helpers'

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'levelup-test-'))
  file = join(dir, 'data.sqlite')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const demo = () => {
  const base = dataset()
  return applyChanges(base, buildDemoData({ today: '2026-11-30', language: 'fr', stamp: '2026-11-30T10:00:00.000Z' }))
}

describe('migrations', () => {
  it('brings a new database to the latest version and does nothing the second time', () => {
    const db = new DatabaseSync(file)
    expect(migrate(db)).toEqual(MIGRATIONS.map((_, i) => i + 1))
    expect(migrate(db)).toEqual([])
    db.close()
  })

  it('applies only the missing steps and rolls a failing step back', () => {
    const db = new DatabaseSync(file)
    migrate(db, ['CREATE TABLE a (x)'])
    db.exec('INSERT INTO a VALUES (1)')
    expect(() => migrate(db, ['CREATE TABLE a (x)', 'CREATE TABLE b (x); THIS IS NOT SQL'])).toThrow()
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'b'").get()).toBeUndefined()
    expect(migrate(db, ['CREATE TABLE a (x)', 'CREATE TABLE b (x)'])).toEqual([2])
    expect(db.prepare('SELECT count(*) AS n FROM a').get()).toMatchObject({ n: 1 })
    db.close()
  })

  it('refuses a database written by a newer version of the app', () => {
    const db = new DatabaseSync(file)
    db.exec('PRAGMA user_version = 99')
    expect(() => migrate(db)).toThrow(/newer/)
    db.close()
  })
})

describe('store', () => {
  it('keeps the data across restarts', () => {
    const first = new Store(file, 'fr')
    first.commit({ put: { tasks: [task({ id: 'a', title: 'Garder' })] } })
    first.close()
    const second = new Store(file, 'en')
    expect(second.read().tasks.map((t) => t.title)).toEqual(['Garder'])
    expect(second.read().settings.language).toBe('fr')
    second.close()
  })

  it('writes a change set completely or not at all', () => {
    const store = new Store(file, 'fr')
    const bad = { put: { tasks: [task({ id: 'ok' })], habits: [{ ...habit(), title: '' }] } }
    expect(() => store.commit(bad)).toThrow(/habits/)
    expect(store.read().tasks).toEqual([])
    expect(() => store.commit({ put: { unknown: [] } } as never)).toThrow()
    store.close()
  })

  it('replaces and wipes everything', () => {
    const store = new Store(file, 'fr')
    store.commit({ put: { tasks: [task({ id: 'old' })] } })
    const next = demo()
    store.replaceAll(next)
    expect(store.read().tasks.map((t) => t.id).sort()).toEqual(next.tasks.map((t) => t.id).sort())
    store.markDelivered(['k'], '2026-11-30')
    store.wipe('en')
    expect(store.read()).toMatchObject({ tasks: [], events: [], settings: { language: 'en', onboardingDone: false } })
    expect(store.deliveredReminders().size).toBe(0)
    store.close()
  })

  it('remembers delivered reminders and forgets old ones', () => {
    const store = new Store(file, 'fr')
    store.markDelivered(['old'], '2026-11-01')
    store.markDelivered(['new', 'new'], '2026-11-30')
    store.pruneReminders('2026-11-20')
    expect([...store.deliveredReminders()]).toEqual(['new'])
    store.close()
  })
})

describe('backups', () => {
  it('creates readable copies and only prunes the automatic ones', () => {
    const store = new Store(file, 'fr')
    store.commit({ put: { tasks: [task({ id: 'a' })] } })
    const backups = join(dir, 'backups')
    const manual = backupDatabase(store, backups, 'manual', new Date(2026, 10, 1, 8, 0, 0))
    for (let day = 1; day <= 9; day++) backupDatabase(store, backups, 'auto', new Date(2026, 10, day, 9, 0, 0), 7)
    expect(listBackups(backups).filter((b) => b.kind === 'auto')).toHaveLength(7)
    expect(existsSync(manual)).toBe(true)
    expect(readdirSync(backups).length).toBe(8)
    const copy = new Store(manual, 'en')
    expect(copy.read().tasks.map((t) => t.id)).toEqual(['a'])
    copy.close()
    store.close()
  })
})

describe('export and import', () => {
  const text = (data = demo()) => JSON.stringify(buildExport(data, '1.0.0', '2026-11-30T10:00:00.000Z'))

  it('round-trips a complete data set and previews it', () => {
    const data = demo()
    const result = parseImport(text(data))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data).toEqual(data)
    expect(result.preview).toMatchObject({ appVersion: '1.0.0', counts: { tasks: data.tasks.length, events: data.events.length } })
    expect(result.warnings).toEqual([])
  })

  it.each([
    ['not json', 'not_json'],
    ['{"hello":1}', 'not_export'],
    [JSON.stringify({ format: 'levelup-export', formatVersion: 99, data: {} }), 'newer_version'],
  ])('rejects %s', (input, code) => {
    expect(parseImport(input)).toMatchObject({ ok: false, code })
  })

  it('rejects invalid or duplicated records and says where', () => {
    const broken = JSON.parse(text())
    broken.data.tasks[0].dueDate = '2026-13-40'
    expect(parseImport(JSON.stringify(broken))).toMatchObject({ ok: false, code: 'invalid', details: [expect.stringContaining('tasks[0].dueDate')] })
    const twice = JSON.parse(text())
    twice.data.tasks.push(twice.data.tasks[0])
    expect(parseImport(JSON.stringify(twice))).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('drops history lines that point to a missing habit, with a warning', () => {
    const file = JSON.parse(text())
    file.data.habitLogs.push({ id: 'ghost_2026-11-30', habitId: 'ghost', date: '2026-11-30', status: 'done' })
    const result = parseImport(JSON.stringify(file))
    expect(result.ok && result.warnings).toEqual([{ code: 'orphan_habit_logs', count: 1 }])
    expect(result.ok && result.data.habitLogs.some((l) => l.habitId === 'ghost')).toBe(false)
  })
})
