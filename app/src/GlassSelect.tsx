import { Children, isValidElement, useEffect, useRef, useState, type ChangeEvent, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { createPortal } from 'react-dom'

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & { children: ReactNode }

export default function GlassSelect({ children, value, onChange, disabled, className = '', ...rest }: Props) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 300 })
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const options = Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode; value?: string; disabled?: boolean }>(child)) return []
    if (child.type === 'option') return [{ value: String(child.props.value ?? child.props.children ?? ''), label: child.props.children, disabled: child.props.disabled }]
    return Children.toArray(child.props.children).flatMap(option => isValidElement<{ children?: ReactNode; value?: string; disabled?: boolean }>(option) && option.type === 'option' ? [{ value: String(option.props.value ?? option.props.children ?? ''), label: option.props.children, disabled: option.props.disabled }] : [])
  })
  const selected = options.find(option => option.value === String(value ?? '')) ?? options[0]
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    const scroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', scroll)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', scroll) }
  }, [open])
  useEffect(() => { if (open) menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus() }, [open])
  const choose = (next: string) => {
    onChange?.({ target: { value: next }, currentTarget: { value: next } } as ChangeEvent<HTMLSelectElement>)
    setOpen(false)
  }
  return <div className={`glass-select ${className}`} ref={root}>
    <select {...rest} value={value} onChange={onChange} disabled={disabled} className="glass-select-native" tabIndex={-1}>{children}</select>
    <button ref={trigger} type="button" className="glass-select-trigger" aria-haspopup="listbox" aria-expanded={open} disabled={disabled} onClick={() => { if (!open && root.current) { const box = root.current.getBoundingClientRect(); const below = window.innerHeight - box.bottom - 12; const longest = Math.max(...options.map(option => String(option.label ?? '').length), 12); const width = Math.min(box.width, Math.max(190, longest * 8 + 48)); const height = Math.min(300, options.length * 42 + 14); setPosition({ top: below >= Math.min(150, height) ? box.bottom + 6 : Math.max(8, box.top - height - 6), left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)), width, maxHeight: below >= Math.min(150, height) ? Math.min(height, below) : Math.min(height, box.top - 16) }) } setOpen(current => !current) }} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); trigger.current?.click() } }}>{selected?.label}<ChevronDown size={16} aria-hidden="true" /></button>
    {open && createPortal(<div ref={menu} className="glass-select-menu" role="listbox" aria-label={rest['aria-label']} style={position} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus() } if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); const buttons = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []); const index = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus() } }}>{options.map(option => <button type="button" role="option" aria-selected={option.value === String(value ?? '')} key={option.value} disabled={option.disabled} onClick={() => choose(option.value)}><span>{option.label}</span>{option.value === String(value ?? '') && <Check size={16} aria-hidden="true" />}</button>)}</div>, document.body)}
  </div>
}
