import { useState } from 'react'
import { clashesFor } from '../../../domain/conflicts'
import { copyWeek } from '../../../domain/weekCopy'
import { addDays, type ISODate } from '../../../shared/dates'
import { DateField, INVALID } from '../../components/fields'
import { Button, Modal } from '../../components/ui'
import { useStore } from '../../state/store'
import { eventTitle } from '../labels'

export function WeekToolsDialog({ targetStart }: { targetStart: ISODate }) {
  const { data, t, fmt, today, commit, closeEditor, newId, stamp } = useStore()
  const [source, setSource] = useState(addDays(targetStart, -7))
  const [target, setTarget] = useState(targetStart)
  const ready = [source, target].every((v) => v && v !== INVALID) && source !== target
  const result = ready ? copyWeek(data, source, target, { newId, stamp: stamp() }) : { events: [], duplicates: 0 }
  const overlapping = result.events.filter((e) => clashesFor(data, { put: { events: [e] } }, [e.id], today).length > 0).length

  const copy = async () => {
    if (await commit({ put: { events: result.events } }, { message: t.weekTools.copied(result.events.length), undo: true })) closeEditor()
  }

  return (
    <Modal
      title={t.weekTools.title}
      onClose={closeEditor}
      footer={
        <>
          <Button variant="ghost" onClick={closeEditor}>{t.common.cancel}</Button>
          <Button variant="primary" disabled={!result.events.length} onClick={copy}>{t.weekTools.copy}</Button>
        </>
      }
    >
      <h3>{t.weekTools.copyTitle}</h3>
      <p className="muted">{t.weekTools.copyHelp}</p>
      <DateField label={t.weekTools.source} value={source} onChange={setSource} />
      <Button small onClick={() => target !== INVALID && setSource(addDays(target, -7))}>{t.weekTools.previousWeek}</Button>
      <DateField label={t.weekTools.target} value={target} onChange={setTarget} />
      <div role="status">
        <p className="strong">{result.events.length ? t.weekTools.preview(result.events.length, result.duplicates) : t.weekTools.nothing}</p>
        <ul>
          {result.events.slice(0, 12).map((e) => <li key={e.id}>{fmt.date(e.date, 'medium')} {e.start} – {e.end} : {eventTitle(t, data, e)}</li>)}
        </ul>
        {overlapping > 0 && <p className="callout callout-warn">{t.weekTools.overlapNote(overlapping)}</p>}
      </div>
    </Modal>
  )
}
