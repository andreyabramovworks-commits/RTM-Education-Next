import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'

function displayDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : ''
}

function parseDate(value: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim())
  if (!match) return ''
  const year = Number(match[3]), month = Number(match[2]), day = Number(match[1])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? `${match[3]}-${match[2]}-${match[1]}` : ''
}

export default function DateTimeField({ value, onChange, withTime = false, label, placeholder = 'дд.мм.гггг' }: {
  value: string; onChange: (value: string) => void; withTime?: boolean; label: string; placeholder?: string
}) {
  const [dateText, setDateText] = useState(displayDate(value.slice(0, 10)))
  const [timeText, setTimeText] = useState(value.slice(11, 16) || '12:00')
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => {
    const date = value.slice(0, 10) || new Date().toISOString().slice(0, 10)
    return new Date(`${date.slice(0, 7)}-01T12:00:00`)
  })
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { setDateText(displayDate(value.slice(0, 10))); if (value.includes('T')) setTimeText(value.slice(11, 16)) }, [value])
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', dismiss); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape) }
  }, [open])
  const selected = value.slice(0, 10)
  const year = month.getFullYear(), monthNumber = month.getMonth()
  const offset = (new Date(year, monthNumber, 1).getDay() + 6) % 7
  const days = new Date(year, monthNumber + 1, 0).getDate()
  function commitDate(text: string) {
    const date = parseDate(text)
    if (date) onChange(date + (withTime ? `T${/^([01]\d|2[0-3]):[0-5]\d$/.test(timeText) ? timeText : '12:00'}` : ''))
    else if (text.trim()) onChange('')
  }
  return <div className="date-time-field" ref={root}>
    <div className="date-time-inputs">
      <button type="button" className="date-time-open" aria-label={`Открыть календарь: ${label}`} aria-expanded={open} onClick={() => setOpen(current => !current)}><CalendarDays size={18} /></button>
      <input aria-label={label} inputMode="numeric" placeholder={placeholder} value={dateText} onChange={event => setDateText(event.target.value)} onBlur={() => commitDate(dateText)} onKeyDown={event => { if (event.key === 'Enter') { commitDate(dateText); setOpen(false) } }} />
      {withTime && <input className="date-time-clock" aria-label="Время окончания" inputMode="numeric" placeholder="чч:мм" value={timeText} onChange={event => setTimeText(event.target.value)} onBlur={() => { if (/^([01]\d|2[0-3]):[0-5]\d$/.test(timeText) && selected) onChange(`${selected}T${timeText}`); else if (selected) onChange('') }} />}
    </div>
    {open && <div className="date-time-popover" role="dialog" aria-label={`Календарь: ${label}`}>
      <div className="date-time-month"><button type="button" aria-label="Предыдущий месяц" onClick={() => setMonth(new Date(year, monthNumber - 1, 1))}><ChevronLeft size={18} /></button><strong>{new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(month)}</strong><button type="button" aria-label="Следующий месяц" onClick={() => setMonth(new Date(year, monthNumber + 1, 1))}><ChevronRight size={18} /></button></div>
      <div className="date-time-grid">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(day => <span key={day}>{day}</span>)}{Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: days }, (_, index) => { const iso = `${year}-${String(monthNumber + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`; return <button type="button" className={iso === selected ? 'selected' : ''} key={iso} onClick={() => { onChange(iso + (withTime ? `T${/^([01]\d|2[0-3]):[0-5]\d$/.test(timeText) ? timeText : '12:00'}` : '')); setOpen(false) }}>{index + 1}</button> })}</div>
      <button type="button" className="date-time-today" onClick={() => { const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`; onChange(iso + (withTime ? `T${timeText}` : '')); setOpen(false) }}>Сегодня</button>
    </div>}
  </div>
}
