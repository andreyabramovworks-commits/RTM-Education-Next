import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

type DialogKind = 'confirm' | 'prompt' | 'alert'

function Dialog({ kind, message, initial, finish }: { kind: DialogKind; message: string; initial: string; finish: (value: string | boolean | null) => void }) {
  const [value, setValue] = useState(initial)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { field.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(kind === 'confirm' ? false : null)
      if (event.key === 'Enter' && kind !== 'prompt') finish(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [finish, kind])
  return <div className="app-dialog-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) finish(kind === 'confirm' ? false : null) }}>
    <section className="app-dialog" role="dialog" aria-modal="true" aria-label={kind === 'prompt' ? 'Введите причину' : kind === 'confirm' ? 'Подтвердите действие' : 'Сообщение'}>
      <button type="button" className="app-dialog-close" aria-label="Закрыть окно" onClick={() => finish(kind === 'confirm' ? false : null)}><X size={18} /></button>
      <h2>{kind === 'prompt' ? 'Укажите данные' : kind === 'confirm' ? 'Подтвердите действие' : 'Сообщение'}</h2>
      <p>{message}</p>
      {kind === 'prompt' && <textarea ref={field} aria-label={message} value={value} onChange={event => setValue(event.target.value)} />}
      <div className="app-dialog-actions">
        {kind !== 'alert' && <button type="button" onClick={() => finish(kind === 'confirm' ? false : null)}>Отмена</button>}
        <button type="button" className="primary" disabled={kind === 'prompt' && !value.trim()} onClick={() => finish(kind === 'prompt' ? value.trim() : true)}>{kind === 'alert' ? 'Понятно' : kind === 'prompt' ? 'Продолжить' : 'Подтвердить'}</button>
      </div>
    </section>
  </div>
}

function openDialog(kind: DialogKind, message: string, initial = ''): Promise<string | boolean | null> {
  return new Promise(resolve => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    let finished = false
    const finish = (value: string | boolean | null) => {
      if (finished) return
      finished = true
      root.unmount()
      host.remove()
      resolve(value)
    }
    root.render(<Dialog kind={kind} message={message} initial={initial} finish={finish} />)
  })
}

export async function appConfirm(message: string): Promise<boolean> { return await openDialog('confirm', message) === true }
export async function appPrompt(message: string, initial = ''): Promise<string | null> {
  const result = await openDialog('prompt', message, initial)
  return typeof result === 'string' ? result : null
}
export async function appAlert(message: string): Promise<void> { await openDialog('alert', message) }
