import { Download, FolderOpen, HardDriveDownload, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BackupInfo, PickResult } from '../../../shared/api'
import { COLLECTION_NAMES } from '../../../shared/schema'
import { countRecords } from '../../../shared/transfer'
import { Button, Checkbox, Modal, Panel, TextField } from '../../components/ui'
import { useStore } from '../../state/store'

type Preview = Extract<PickResult, { status: 'preview' }>

function ImportPreviewDialog({ pick, onClose, onDone }: { pick: Preview; onClose(): void; onDone(): void }) {
  const { data, t, fmt, replaceData, toast } = useStore()
  const [busy, setBusy] = useState(false)
  const current = countRecords(data)
  const apply = async () => {
    setBusy(true)
    const result = await window.levelup.applyImport(pick.token)
    setBusy(false)
    if (!result.ok) return toast({ tone: 'error', message: `${t.errors.actionFailed} ${t.errors.technical(result.message)}` })
    replaceData(result.data)
    toast({ message: t.data.imported })
    onDone()
    onClose()
  }
  return (
    <Modal title={t.data.previewTitle} onClose={onClose} footer={<><Button variant="ghost" data-autofocus onClick={onClose}>{t.common.cancel}</Button><Button variant="danger" disabled={busy} onClick={apply}>{t.data.replace}</Button></>}>
      <p>{t.data.previewFrom(pick.preview.exportedAt ? fmt.dateTime(pick.preview.exportedAt) : '?', pick.preview.appVersion)}</p>
      <table>
        <thead><tr>{t.data.previewColumns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {COLLECTION_NAMES.filter((n) => current[n] || pick.preview.counts[n]).map((name) => (
            <tr key={name}><th scope="row">{t.data.collections[name]}</th><td>{current[name]}</td><td>{pick.preview.counts[name]}</td></tr>
          ))}
        </tbody>
      </table>
      {pick.warnings.map((w) => <p key={w.code} className="callout callout-warn">{t.data.orphans(w.count)}</p>)}
      <p className="callout callout-warn">{t.data.replaceWarning}</p>
    </Modal>
  )
}

function DeleteAllDialog({ onClose, onDone }: { onClose(): void; onDone(): void }) {
  const { data, info, t, replaceData, toast, navigate } = useStore()
  const [word, setWord] = useState('')
  const [deleteBackups, setDeleteBackups] = useState(false)
  const confirmed = word.trim() === t.data.confirmWord
  const wipe = async () => {
    const result = await window.levelup.wipe({ deleteBackups, language: data.settings.language })
    if (!result.ok) return toast({ tone: 'error', message: `${t.errors.actionFailed} ${t.errors.technical(result.message)}` })
    onDone()
    navigate('home')
    replaceData(result.data)
    toast({ message: t.data.deleted })
  }
  return (
    <Modal title={t.data.deleteTitle} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button><Button variant="danger" disabled={!confirmed} onClick={wipe}>{t.data.deleteFinal}</Button></>}>
      <p>{t.data.deleteHelp}</p>
      <ul>
        {COLLECTION_NAMES.filter((n) => data[n].length).map((name) => <li key={name}>{t.data.collections[name]} : {data[name].length}</li>)}
      </ul>
      <Checkbox checked={deleteBackups} onChange={setDeleteBackups} label={t.data.deleteBackups} hint={`${t.data.deleteBackupsHelp} ${info.backupDir}`} />
      <p className="muted">{t.data.exportsNote}</p>
      <TextField label={t.data.typeToConfirm(t.data.confirmWord)} value={word} onChange={setWord} autoFocus />
    </Modal>
  )
}

export function DataSection() {
  const { data, info, t, fmt, toast } = useStore()
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [pick, setPick] = useState<Preview | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [importError, setImportError] = useState<{ message: string; details?: string[] } | null>(null)

  const refresh = () => void window.levelup.listBackups().then(setBackups)
  useEffect(refresh, [data])

  const exportData = async () => {
    const result = await window.levelup.exportData()
    if (result.status === 'saved') toast({ message: t.data.exported(result.path) })
    else if (result.status === 'error') toast({ tone: 'error', message: `${t.errors.actionFailed} ${t.errors.technical(result.message)}` })
  }
  const show = (result: PickResult) => {
    setImportError(null)
    if (result.status === 'preview') setPick(result)
    else if (result.status === 'error') setImportError({ message: t.data.errors[result.code], details: result.details })
  }
  const backupNow = async () => {
    const result = await window.levelup.createBackup()
    if (result.ok) toast({ message: t.data.backupDone })
    else toast({ tone: 'error', message: `${t.errors.actionFailed} ${t.errors.technical(result.message)}` })
    refresh()
  }

  return (
    <>
      <Panel title={t.data.title} id="settings-data">
        <p>{t.data.location}</p>
        <p><code className="path">{info.dataDir}</code></p>
        <Button icon={FolderOpen} onClick={() => void window.levelup.openDataFolder()}>{t.data.openFolder}</Button>
        <div className="data-actions">
          <div>
            <h3>{t.data.exportTitle}</h3>
            <p className="muted">{t.data.exportHelp}</p>
            <Button icon={Download} onClick={() => void exportData()}>{t.data.exportButton}</Button>
          </div>
          <div>
            <h3>{t.data.importTitle}</h3>
            <p className="muted">{t.data.importHelp}</p>
            <Button icon={Upload} onClick={async () => show(await window.levelup.pickImport())}>{t.data.importButton}</Button>
          </div>
        </div>
        {importError && (
          <div className="callout callout-warn" role="alert">
            <p><strong>{importError.message}</strong></p>
            {importError.details && <ul>{importError.details.map((d) => <li key={d}><code>{d}</code></li>)}</ul>}
          </div>
        )}
        <h3>{t.data.backupTitle}</h3>
        <p className="muted">{t.data.backupHelp}</p>
        <p><code className="path">{info.backupDir}</code></p>
        <Button icon={HardDriveDownload} onClick={() => void backupNow()}>{t.data.backupNow}</Button>
        {backups.length === 0 ? <p className="muted">{t.data.noBackups}</p> : (
          <ul className="plain-list rows backups">
            {backups.map((b) => (
              <li key={b.name}>
                <span className="row-date">{fmt.dateTime(b.createdAt)}</span>
                <span>{t.data.backupKinds[b.kind]}</span>
                <span className="muted">{t.data.kilobytes(Math.max(1, Math.round(b.size / 1024)))}</span>
                <Button small icon={RotateCcw} onClick={async () => show(await window.levelup.previewBackup(b.name))}>{t.data.restore}</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={t.data.deleteTitle} className="danger-zone">
        <p>{t.data.deleteHelp}</p>
        <Button variant="danger" icon={Trash2} onClick={() => setDeleting(true)}>{t.data.deleteButton}</Button>
      </Panel>
      {pick && <ImportPreviewDialog pick={pick} onClose={() => setPick(null)} onDone={refresh} />}
      {deleting && <DeleteAllDialog onClose={() => setDeleting(false)} onDone={() => setDeleting(false)} />}
    </>
  )
}
