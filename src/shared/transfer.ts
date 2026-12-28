/** Readable JSON export, and validation of a file before it is allowed to replace anything. */
import { COLLECTION_NAMES, zCollections, zSettings, type CollectionName, type Dataset } from './schema'

export const EXPORT_FORMAT = 'levelup-export'
export const EXPORT_VERSION = 1
export const MAX_IMPORT_BYTES = 25 * 1024 * 1024

export type ImportPreview = { appVersion: string; exportedAt: string; counts: Record<CollectionName, number> }
export type ImportWarning = { code: 'orphan_habit_logs'; count: number }
export type ImportErrorCode = 'not_json' | 'not_export' | 'newer_version' | 'invalid' | 'too_large' | 'unreadable'
export type ImportResult =
  | { ok: true; data: Dataset; preview: ImportPreview; warnings: ImportWarning[] }
  | { ok: false; code: ImportErrorCode; details?: string[] }

export function buildExport(data: Dataset, appVersion: string, exportedAt: string) {
  return { format: EXPORT_FORMAT, formatVersion: EXPORT_VERSION, appVersion, exportedAt, data }
}

export function countRecords(data: Dataset): Record<CollectionName, number> {
  return Object.fromEntries(COLLECTION_NAMES.map((name) => [name, data[name].length])) as Record<CollectionName, number>
}

export function parseImport(text: string): ImportResult {
  let file: Record<string, unknown>
  try {
    file = JSON.parse(text)
  } catch {
    return { ok: false, code: 'not_json' }
  }
  if (!file || file.format !== EXPORT_FORMAT || typeof file.data !== 'object' || !file.data) {
    return { ok: false, code: 'not_export' }
  }
  if (typeof file.formatVersion !== 'number' || file.formatVersion > EXPORT_VERSION) {
    return { ok: false, code: 'newer_version' }
  }

  const source = file.data as Record<string, unknown>
  const errors = new Map<string, string>()
  const report = (path: string, message: string) => {
    if (errors.size < 8 && !errors.has(path)) errors.set(path, `${path}: ${message}`)
  }
  const data: Record<string, unknown> = {}

  const settings = zSettings.safeParse(source.settings)
  if (settings.success) data.settings = settings.data
  else for (const issue of settings.error.issues) report(['settings', ...issue.path].join('.'), issue.message)

  for (const name of COLLECTION_NAMES) {
    const rows = source[name] ?? []
    if (!Array.isArray(rows)) {
      report(name, 'expected a list')
      continue
    }
    const ids = new Set<string>()
    data[name] = rows.map((row, index) => {
      const parsed = zCollections[name].safeParse(row)
      if (!parsed.success) {
        for (const issue of parsed.error.issues) report(`${name}[${index}].${issue.path.join('.')}`, issue.message)
        return row
      }
      if (ids.has(parsed.data.id)) report(`${name}[${index}].id`, 'duplicate id')
      ids.add(parsed.data.id)
      return parsed.data
    })
  }
  if (errors.size) return { ok: false, code: 'invalid', details: [...errors.values()] }

  const result = data as unknown as Dataset
  const warnings: ImportWarning[] = []
  const habits = new Set(result.habits.map((h) => h.id))
  const kept = result.habitLogs.filter((l) => habits.has(l.habitId))
  if (kept.length < result.habitLogs.length) {
    warnings.push({ code: 'orphan_habit_logs', count: result.habitLogs.length - kept.length })
    result.habitLogs = kept
  }
  return {
    ok: true,
    data: result,
    preview: {
      appVersion: String(file.appVersion ?? '?'),
      exportedAt: String(file.exportedAt ?? ''),
      counts: countRecords(result),
    },
    warnings,
  }
}
