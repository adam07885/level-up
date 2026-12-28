import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type LevelUpApi } from '../shared/api'
import type { Reminder } from '../domain/reminders'

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const api: LevelUpApi = {
  load: () => invoke(CHANNELS.load),
  commit: (changes) => invoke(CHANNELS.commit, changes),
  exportData: () => invoke(CHANNELS.exportData),
  pickImport: () => invoke(CHANNELS.pickImport),
  previewBackup: (name) => invoke(CHANNELS.previewBackup, name),
  applyImport: (token) => invoke(CHANNELS.applyImport, token),
  listBackups: () => invoke(CHANNELS.listBackups),
  createBackup: () => invoke(CHANNELS.createBackup),
  openDataFolder: () => invoke(CHANNELS.openDataFolder),
  wipe: (options) => invoke(CHANNELS.wipe, options),
  testNotification: () => invoke(CHANNELS.testNotification),
  onReminder: (listener) => {
    const handler = (_event: unknown, reminder: Reminder) => listener(reminder)
    ipcRenderer.on(CHANNELS.reminder, handler)
    return () => ipcRenderer.removeListener(CHANNELS.reminder, handler)
  },
}

contextBridge.exposeInMainWorld('levelup', api)
