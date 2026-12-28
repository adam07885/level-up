import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, session, shell, Tray,
  type IpcMainInvokeEvent,
} from 'electron'
import branding from '../../branding.json'
import { dictionary, reminderMessage } from '../i18n'
import { dueReminders, remindersForDate } from '../domain/reminders'
import { CHANNELS, type AppInfo, type PickResult } from '../shared/api'
import { addDays, nowTime, todayISO } from '../shared/dates'
import type { Dataset, Language } from '../shared/schema'
import { buildExport, MAX_IMPORT_BYTES, parseImport } from '../shared/transfer'
import { autoBackupIfNeeded, backupDatabase, deleteAllBackups, listBackups, readBackup } from './backup'
import { Store } from './db'

const devServer = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL

// The data folder uses a fixed internal name: renaming the product or updating it keeps the data.
app.setName(branding.productName)
const dataDir =
  process.env.LEVELUP_DATA_DIR ||
  join(app.getPath('appData'), app.isPackaged ? branding.dataDirName : `${branding.dataDirName}-dev`)
mkdirSync(dataDir, { recursive: true })
app.setPath('userData', dataDir)
app.setAppUserModelId(branding.appId)

const databaseFile = join(dataDir, 'levelup.sqlite')
const backupDir = join(dataDir, 'backups')
const iconPath = join(__dirname, '../../build/icon.ico')

let store: Store
let window: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let cache: Dataset | null = null
let timer: NodeJS.Timeout | undefined
const pendingImports = new Map<string, Dataset>()

const systemLanguage = (): Language => (app.getLocale().toLowerCase().startsWith('fr') ? 'fr' : 'en')
const current = (): Dataset => (cache ??= store.read())
const invalidate = () => {
  cache = null
}

function applySettings() {
  const { settings } = current()
  nativeTheme.themeSource = settings.theme
  const wantsTray = settings.notifications.enabled && settings.notifications.closeToTray
  if (!wantsTray) {
    tray?.destroy()
    tray = null
    return
  }
  const t = dictionary(settings.language)
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(iconPath))
    tray.on('click', showWindow)
  }
  tray.setToolTip(branding.productName)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: t.tray.open, click: showWindow },
      { type: 'separator' },
      { label: t.tray.quit, click: () => { quitting = true; app.quit() } },
    ]),
  )
}

function showWindow() {
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function notify(title: string, body: string): boolean {
  if (!Notification.isSupported()) return false
  const notification = new Notification({ title, body, icon: iconPath })
  notification.on('click', showWindow)
  notification.show()
  return true
}

function tick() {
  try {
    autoBackupIfNeeded(store, backupDir)
    const data = current()
    if (!data.settings.notifications.enabled) return
    const today = todayISO()
    const due = dueReminders(remindersForDate(data, today), nowTime(), store.deliveredReminders())
    if (!due.length) return
    store.markDelivered(due.map((r) => r.key), today)
    store.pruneReminders(addDays(today, -14))
    const t = dictionary(data.settings.language)
    for (const reminder of due) {
      const message = reminderMessage(t, reminder)
      notify(message.title, message.body)
      window?.webContents.send(CHANNELS.reminder, reminder)
    }
  } catch (error) {
    console.error('Reminder check failed', error)
  }
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    title: branding.productName,
    icon: iconPath,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#131a28' : '#f3f5f9',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  const view = window.webContents
  view.setWindowOpenHandler(() => ({ action: 'deny' }))
  view.on('will-navigate', (event) => event.preventDefault())
  // Without the default menu, zoom shortcuts are provided here so text size stays adjustable.
  view.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control || input.alt) return
    const step = input.key === '+' || input.key === '=' ? 0.5 : input.key === '-' ? -0.5 : 0
    if (step) view.setZoomLevel(Math.max(-1.5, Math.min(3, view.getZoomLevel() + step)))
    else if (input.key === '0') view.setZoomLevel(0)
    else return
    event.preventDefault()
  })
  window.once('ready-to-show', () => window?.show())
  window.on('close', (event) => {
    if (quitting || !tray) return
    event.preventDefault()
    window?.hide()
  })
  window.on('closed', () => {
    window = null
  })
  if (devServer) void window.loadURL(devServer)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

function info(): AppInfo {
  return {
    productName: branding.productName,
    version: app.getVersion(),
    packaged: app.isPackaged,
    dataDir,
    backupDir,
    notificationsSupported: Notification.isSupported(),
    unreadableRows: store.unreadableRows,
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

function guard(event: IpcMainInvokeEvent) {
  if (!window || event.sender !== window.webContents) throw new Error('Unknown sender')
}

function handle<A extends unknown[], R>(channel: string, work: (...args: A) => R | Promise<R>) {
  ipcMain.handle(channel, (event, ...args) => {
    guard(event)
    return work(...(args as A))
  })
}

function preview(text: string): PickResult {
  const result = parseImport(text)
  if (!result.ok) return { status: 'error', code: result.code, details: result.details }
  const token = randomUUID()
  pendingImports.clear()
  pendingImports.set(token, result.data)
  return { status: 'preview', token, preview: result.preview, warnings: result.warnings }
}

function registerHandlers() {
  handle(CHANNELS.load, () => {
    try {
      invalidate()
      return { ok: true, data: current(), info: info() }
    } catch (error) {
      return { ok: false, message: message(error) }
    }
  })

  handle(CHANNELS.commit, (changes: unknown) => {
    try {
      store.commit(changes)
      invalidate()
      if ((changes as { settings?: unknown }).settings) applySettings()
      return { ok: true }
    } catch (error) {
      return { ok: false, message: message(error) }
    }
  })

  handle(CHANNELS.exportData, async () => {
    const choice = await dialog.showSaveDialog(window!, {
      defaultPath: join(app.getPath('documents'), `levelup-export-${todayISO()}.json`),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (choice.canceled || !choice.filePath) return { status: 'cancelled' }
    try {
      const content = JSON.stringify(buildExport(current(), app.getVersion(), new Date().toISOString()), null, 2)
      // Write next to the target first so a failure never leaves a half-written export.
      writeFileSync(`${choice.filePath}.partial`, content, 'utf8')
      renameSync(`${choice.filePath}.partial`, choice.filePath)
      return { status: 'saved', path: choice.filePath }
    } catch (error) {
      return { status: 'error', message: message(error) }
    }
  })

  handle(CHANNELS.pickImport, async (): Promise<PickResult> => {
    const choice = await dialog.showOpenDialog(window!, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] })
    const file = choice.filePaths[0]
    if (choice.canceled || !file) return { status: 'cancelled' }
    try {
      if (statSync(file).size > MAX_IMPORT_BYTES) return { status: 'error', code: 'too_large' }
      return preview(readFileSync(file, 'utf8'))
    } catch {
      return { status: 'error', code: 'unreadable' }
    }
  })

  handle(CHANNELS.previewBackup, (name: string): PickResult => {
    try {
      const stamp = listBackups(backupDir).find((b) => b.name === name)?.createdAt ?? ''
      return preview(JSON.stringify(buildExport(readBackup(backupDir, name), app.getVersion(), stamp)))
    } catch {
      return { status: 'error', code: 'unreadable' }
    }
  })

  handle(CHANNELS.applyImport, (token: string) => {
    const data = pendingImports.get(token)
    if (!data) return { ok: false, message: 'Nothing to import' }
    try {
      backupDatabase(store, backupDir, 'before-import', new Date(), 5)
      store.replaceAll(data)
      pendingImports.clear()
      invalidate()
      applySettings()
      return { ok: true, data: current() }
    } catch (error) {
      return { ok: false, message: message(error) }
    }
  })

  handle(CHANNELS.listBackups, () => listBackups(backupDir))

  handle(CHANNELS.createBackup, () => {
    try {
      backupDatabase(store, backupDir, 'manual')
      return { ok: true }
    } catch (error) {
      return { ok: false, message: message(error) }
    }
  })

  handle(CHANNELS.openDataFolder, async () => {
    await shell.openPath(dataDir)
  })

  handle(CHANNELS.wipe, (options: { deleteBackups: boolean; language: Language }) => {
    try {
      if (!options?.deleteBackups) backupDatabase(store, backupDir, 'before-delete', new Date(), 3)
      store.wipe(options.language === 'en' ? 'en' : 'fr')
      if (options.deleteBackups) deleteAllBackups(backupDir)
      invalidate()
      applySettings()
      return { ok: true, data: current() }
    } catch (error) {
      return { ok: false, message: message(error) }
    }
  })

  handle(CHANNELS.testNotification, () => {
    const t = dictionary(current().settings.language)
    return notify(t.reminderText.testTitle, t.reminderText.testBody)
  })
}

function blockNetwork() {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  if (devServer) return
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) =>
    callback({ cancel: true }),
  )
}

function start() {
  try {
    store = new Store(databaseFile, systemLanguage())
    current()
  } catch (error) {
    const text = systemLanguage() === 'fr'
      ? ['Impossible d’ouvrir tes données', `La base n’a pas pu être lue. Rien n’a été supprimé. Une sauvegarde se trouve peut-être dans :\n${backupDir}`]
      : ['Your data could not be opened', `The database could not be read. Nothing was deleted. A backup may be available in:\n${backupDir}`]
    dialog.showErrorBox(text[0]!, `${text[1]}\n\n${message(error)}`)
    void shell.openPath(dataDir)
    app.quit()
    return
  }
  Menu.setApplicationMenu(null)
  blockNetwork()
  registerHandlers()
  try {
    autoBackupIfNeeded(store, backupDir)
  } catch (error) {
    console.error('Automatic backup failed', error)
  }
  applySettings()
  createWindow()
  timer = setInterval(tick, 30_000)
}

// A single running instance: two writers or duplicate reminders are never possible.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
  app.on('before-quit', () => {
    quitting = true
  })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    clearInterval(timer)
    store?.close()
  })
  void app.whenReady().then(start)
}
