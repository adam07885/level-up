import { X, type LucideIcon } from 'lucide-react'
import {
  useEffect, useId, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode,
} from 'react'
import { useStore } from '../state/store'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  icon?: LucideIcon
  small?: boolean
}

export function Button({ variant = 'secondary', icon: Icon, small, children, className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={`btn btn-${variant}${small ? ' btn-small' : ''} ${className}`} {...props}>
      {Icon && <Icon aria-hidden="true" size={small ? 15 : 17} />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...props}>
      <Icon aria-hidden="true" size={17} />
    </button>
  )
}

export function Field({ label, hint, error, children, className = '' }: {
  label: string
  hint?: string
  error?: string | null
  className?: string
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode
}) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </div>
  )
}

type CommonField = { label: string; hint?: string; error?: string | null; className?: string }

export function TextField({ value, onChange, placeholder, maxLength = 200, autoFocus, ...field }: CommonField & {
  value: string; onChange(value: string): void; placeholder?: string; maxLength?: number; autoFocus?: boolean
}) {
  return (
    <Field {...field}>
      {(aria) => <input {...aria} type="text" value={value} placeholder={placeholder} maxLength={maxLength} data-autofocus={autoFocus || undefined} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

export function TextArea({ value, onChange, rows = 4, ...field }: CommonField & { value: string; onChange(value: string): void; rows?: number }) {
  return (
    <Field {...field}>
      {(aria) => <textarea {...aria} rows={rows} value={value} maxLength={20000} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  )
}

export function Select<T extends string>({ value, onChange, options, ...field }: CommonField & {
  value: T; onChange(value: NoInfer<T>): void; options: { value: NoInfer<T>; label: string }[]
}) {
  return (
    <Field {...field}>
      {(aria) => (
        <select {...aria} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  )
}

export function Checkbox({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange(value: boolean): void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="check">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.checked)} />
      <div>
        <label htmlFor={id}>{label}</label>
        {hint && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      </div>
    </div>
  )
}

/** A set of mutually exclusive choices, built on native radio buttons for keyboard support. */
export function Segmented<T extends string>({ legend, value, onChange, options, hideLegend }: {
  legend: string; value: T; onChange(value: NoInfer<T>): void; options: { value: NoInfer<T>; label: string }[]; hideLegend?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="segmented">
      <legend className={hideLegend ? 'sr-only' : ''}>{legend}</legend>
      <div className="segmented-row">
        {options.map((o) => (
          <label key={o.value} className={o.value === value ? 'is-selected' : ''}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function WeekdayPicker({ legend, value, onChange, error, disabledDays = [] }: {
  legend: string; value: number[]; onChange(value: number[]): void; error?: string | null; disabledDays?: number[]
}) {
  const { fmt, data } = useStore()
  const days = data.settings.weekStartsOn === 7 ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7]
  return (
    <fieldset className="weekdays">
      <legend>{legend}</legend>
      <div className="weekdays-row">
        {days.map((day) => (
          <label key={day} className={value.includes(day) ? 'is-selected' : ''} title={fmt.weekday(day)}>
            <input
              type="checkbox"
              checked={value.includes(day)}
              disabled={disabledDays.includes(day)}
              aria-label={fmt.weekday(day)}
              onChange={() => onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort())}
            />
            <span aria-hidden="true">{fmt.weekday(day, 'short')}</span>
          </label>
        ))}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  )
}

export function Panel({ title, actions, children, className = '', id }: {
  title?: string; actions?: ReactNode; children: ReactNode; className?: string; id?: string
}) {
  const headingId = useId()
  return (
    <section className={`panel ${className}`} aria-labelledby={title ? headingId : undefined} id={id}>
      {(title || actions) && (
        <header className="panel-head">
          {title && <h2 id={headingId}>{title}</h2>}
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function EmptyState({ icon: Icon, text, children }: { icon: LucideIcon; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon aria-hidden="true" size={26} />
      <p>{text}</p>
      {children && <div className="empty-actions">{children}</div>}
    </div>
  )
}

export function Badge({ tone = 'neutral', icon: Icon, children }: { tone?: 'neutral' | 'accent' | 'warn' | 'ok' | 'danger'; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`badge badge-${tone}`}>
      {Icon && <Icon aria-hidden="true" size={12} />}
      {children}
    </span>
  )
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span style={{ width: `${percent}%` }} />
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: NoInfer<T>; label: string }[]; value: T; onChange(value: NoInfer<T>): void; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const onKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const index = (tabs.findIndex((x) => x.value === value) + step + tabs.length) % tabs.length
    onChange(tabs[index]!.value)
    ref.current?.querySelectorAll('button')[index]?.focus()
  }
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref} onKeyDown={onKey}>
      {tabs.map((tab) => (
        <button key={tab.value} type="button" role="tab" aria-selected={tab.value === value} tabIndex={tab.value === value ? 0 : -1} onClick={() => onChange(tab.value)}>
          {tab.label}
        </button>
      ))}
    </div>
  )
}

/** Native modal dialog: focus is trapped, Escape closes, and focus returns to the opener. */
/** True once a form differs from what it showed when it opened. */
export function useDirty(draft: unknown): boolean {
  const initial = useRef(JSON.stringify(draft))
  return JSON.stringify(draft) !== initial.current
}

export function Modal({ title, onClose, children, footer, size = 'medium', dirty }: {
  title: string; onClose(): void; children: ReactNode; footer?: ReactNode; size?: 'small' | 'medium' | 'large'
  /** Unsaved input: leaving by Escape or the close button asks first. */
  dirty?: boolean
}) {
  const { t, toasts, dismissToast, confirm } = useStore()
  const requestClose = async () => {
    if (!dirty || (await confirm(t.common.discardTitle, t.common.discardBody, t.common.discard))) onClose()
  }
  // The page behind a modal dialog is inert and dimmed, so errors are repeated inside the dialog.
  const errors = toasts.filter((x) => x.tone === 'error')
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement as HTMLElement | null
    dialog.showModal()
    const target = dialog.querySelector<HTMLElement>('[data-autofocus]') ??
      dialog.querySelector<HTMLElement>('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button')
    target?.focus()
    return () => {
      dialog.close()
      if (opener?.isConnected) opener.focus()
    }
  }, [])
  return (
    <dialog ref={ref} className={`modal modal-${size}`} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); void requestClose() }}>
      <header className="modal-head">
        <h2 id={titleId}>{title}</h2>
        <IconButton icon={X} label={t.common.close} onClick={() => void requestClose()} />
      </header>
      <div className="modal-body">{children}</div>
      {errors.map((error) => (
        <div key={error.id} className="modal-error" role="alert">
          <p>{error.message}</p>
          <IconButton icon={X} label={t.common.close} onClick={() => dismissToast(error.id)} />
        </div>
      ))}
      {footer && <footer className="modal-foot">{footer}</footer>}
    </dialog>
  )
}

export function QuestionDialog() {
  const { question, t } = useStore()
  if (!question) return null
  return (
    <Modal
      title={question.title}
      size="small"
      onClose={() => question.resolve(null)}
      footer={
        <>
          <Button variant="ghost" data-autofocus onClick={() => question.resolve(null)}>{t.common.cancel}</Button>
          {question.actions.map((a) => (
            <Button key={a.id} variant={a.variant} onClick={() => question.resolve(a.id)}>{a.label}</Button>
          ))}
        </>
      }
    >
      <p>{question.body}</p>
    </Modal>
  )
}

export function Toasts() {
  const { toasts, dismissToast, t } = useStore()
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
          <p>{toast.message}</p>
          {toast.action && (
            <Button small onClick={() => { dismissToast(toast.id); toast.action!.run() }}>{toast.action.label}</Button>
          )}
          <IconButton icon={X} label={t.common.close} onClick={() => dismissToast(toast.id)} />
        </div>
      ))}
    </div>
  )
}
