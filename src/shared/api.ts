/** The only surface the interface can use to reach the computer. */
import type { ChangeSet } from '../domain/changes'
import type { Reminder } from '../domain/reminders'
import type { BackupInfo } from '../main/backup'
import type { Dataset, Language } from './schema'
import type { ImportErrorCode, ImportPreview, ImportWarning } from './transfer'

export type AppInfo = {
  productName: string
  version: string
  packaged: boolean
  dataDir: string
  backupDir: string
  notificationsSupported: boolean
  unreadableRows: number
}

export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string }

export type PickResult =
  | { status: 'cancelled' }
  | { status: 'error'; code: ImportErrorCode; details?: string[] }
  | { status: 'preview'; token: string; preview: ImportPreview; warnings: ImportWarning[] }

export type { BackupInfo }

export type LevelUpApi = {
  load(): Promise<Result<{ data: Dataset; info: AppInfo }>>
  commit(changes: ChangeSet): Promise<Result>
  exportData(): Promise<{ status: 'cancelled' } | { status: 'saved'; path: string } | { status: 'error'; message: string }>
  pickImport(): Promise<PickResult>
  previewBackup(name: string): Promise<PickResult>
  applyImport(token: string): Promise<Result<{ data: Dataset }>>
  listBackups(): Promise<BackupInfo[]>
  createBackup(): Promise<Result>
  openDataFolder(): Promise<void>
  wipe(options: { deleteBackups: boolean; language: Language }): Promise<Result<{ data: Dataset }>>
  testNotification(): Promise<boolean>
  onReminder(listener: (reminder: Reminder) => void): () => void
}

export const CHANNELS = {
  load: 'levelup:load',
  commit: 'levelup:commit',
  exportData: 'levelup:export',
  pickImport: 'levelup:pick-import',
  previewBackup: 'levelup:preview-backup',
  applyImport: 'levelup:apply-import',
  listBackups: 'levelup:list-backups',
  createBackup: 'levelup:create-backup',
  openDataFolder: 'levelup:open-data-folder',
  wipe: 'levelup:wipe',
  testNotification: 'levelup:test-notification',
  reminder: 'levelup:reminder',
} as const
