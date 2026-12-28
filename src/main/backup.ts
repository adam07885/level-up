import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { todayISO } from '../shared/dates'
import type { Dataset } from '../shared/schema'
import { Store } from './db'

export const BACKUP_KINDS = ['auto', 'manual', 'before-import', 'before-delete'] as const
export type BackupKind = (typeof BACKUP_KINDS)[number]
export type BackupInfo = { name: string; kind: BackupKind; createdAt: string; size: number }

const NAME_RE = /^levelup-(auto|manual|before-import|before-delete)-(\d{8})-(\d{6})(?:-\d+)?\.sqlite$/

export function listBackups(dir: string): BackupInfo[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .flatMap((name) => {
      const match = NAME_RE.exec(name)
      if (!match) return []
      const [, kind, d, t] = match as unknown as [string, BackupKind, string, string]
      const createdAt = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4)}`
      return [{ name, kind, createdAt, size: statSync(join(dir, name)).size }]
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function backupDatabase(store: Store, dir: string, kind: BackupKind, now = new Date(), keep?: number): string {
  mkdirSync(dir, { recursive: true })
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${todayISO(now).replaceAll('-', '')}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  let file = join(dir, `levelup-${kind}-${stamp}.sqlite`)
  for (let n = 2; existsSync(file); n++) file = join(dir, `levelup-${kind}-${stamp}-${n}.sqlite`)
  store.copyTo(file)
  if (keep) {
    for (const old of listBackups(dir).filter((b) => b.kind === kind).slice(keep)) rmSync(join(dir, old.name))
  }
  return file
}

/** One automatic copy per day of use; the last seven are kept. */
export function autoBackupIfNeeded(store: Store, dir: string, now = new Date()) {
  const today = todayISO(now)
  if (listBackups(dir).some((b) => b.kind === 'auto' && b.createdAt.startsWith(today))) return
  backupDatabase(store, dir, 'auto', now, 7)
}

/** Reads a backup through a temporary copy, so the backup file itself is never modified. */
export function readBackup(dir: string, name: string): Dataset {
  if (!NAME_RE.test(name) || basename(name) !== name) throw new Error('Unknown backup')
  const temp = mkdtempSync(join(tmpdir(), 'levelup-restore-'))
  try {
    const copy = join(temp, 'restore.sqlite')
    copyFileSync(join(dir, name), copy)
    const store = new Store(copy, 'fr')
    try {
      return store.read()
    } finally {
      store.close()
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

export function deleteAllBackups(dir: string) {
  for (const backup of listBackups(dir)) rmSync(join(dir, backup.name), { force: true })
}
