import { NotebookPen, Pin, PinOff, Plus, Search, Target } from 'lucide-react'
import { useState } from 'react'
import { NOTE_TYPES, type NoteType } from '../../../shared/schema'
import { capitalize } from '../../../i18n/format'
import { Badge, Button, Checkbox, EmptyState, Field, IconButton, PageHeader } from '../../components/ui'
import { useStore } from '../../state/store'

export function NotesPage() {
  const { data, t, fmt, openEditor, commit, stamp } = useStore()
  const [type, setType] = useState<NoteType | 'all'>('all')
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase()
  const notes = data.notes
    .filter((n) => (type === 'all' || n.type === type) && (!needle || `${n.title} ${n.body}`.toLocaleLowerCase().includes(needle)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))

  return (
    <>
      <PageHeader title={t.notes.title} subtitle={t.notes.subtitle} actions={
        <>
          <Button icon={NotebookPen} onClick={() => openEditor({ type: 'note', defaults: { type: 'weekly' } })}>{t.notes.types.weekly}</Button>
          <Button icon={Target} onClick={() => openEditor({ type: 'note', defaults: { type: 'goal' } })}>{t.notes.types.goal}</Button>
          <Button variant="primary" icon={Plus} onClick={() => openEditor({ type: 'note' })}>{t.notes.add}</Button>
        </>
      } />
      <div className="toolbar">
        <fieldset className="filter-chips">
          <legend className="sr-only">{t.notes.type}</legend>
          {(['all', ...NOTE_TYPES] as const).map((value) => (
            <label key={value} className={type === value ? 'is-selected' : ''}>
              <input type="radio" name="note-type" checked={type === value} onChange={() => setType(value)} />
              {value === 'all' ? t.common.all : t.notes.types[value]}
            </label>
          ))}
        </fieldset>
        <Field label={t.common.search} className="compact">
          {(aria) => <div className="search-input"><Search aria-hidden="true" size={15} /><input {...aria} type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></div>}
        </Field>
      </div>
      {notes.length === 0 ? (
        <EmptyState icon={NotebookPen} text={data.notes.length ? t.notes.noMatch : t.notes.empty}>
          <Button onClick={() => openEditor({ type: 'note', defaults: { type: type === 'all' ? 'quick' : type } })}>{t.notes.add}</Button>
        </EmptyState>
      ) : (
        <div className="card-grid">
          {notes.map((note) => (
            <article key={note.id} className={`card note-card${note.pinned ? ' is-pinned' : ''}`}>
              <header>
                <Badge tone={note.pinned ? 'accent' : 'neutral'} icon={note.pinned ? Pin : undefined}>{t.notes.types[note.type]}</Badge>
                <IconButton icon={note.pinned ? PinOff : Pin} label={`${note.pinned ? t.notes.unpin : t.notes.pin} — ${note.title || t.notes.untitled}`}
                  onClick={() => void commit({ put: { notes: [{ ...note, pinned: !note.pinned, updatedAt: stamp() }] } })} />
              </header>
              <button type="button" className="note-open" onClick={() => openEditor({ type: 'note', id: note.id })}>
                <h2>{note.title || t.notes.untitled}</h2>
                {note.body && <p>{note.body.slice(0, 220)}{note.body.length > 220 ? '…' : ''}</p>}
              </button>
              {note.type === 'goal' && <Checkbox checked={note.goalDone} label={t.notes.goalDone} onChange={(goalDone) => void commit({ put: { notes: [{ ...note, goalDone, updatedAt: stamp() }] } })} />}
              <p className="muted">{capitalize(fmt.date(note.date, 'medium'))}</p>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
