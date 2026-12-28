import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Award, BookOpenCheck, ChevronDown, ClipboardList, FileText, FolderOpen, GraduationCap, Medal, Search, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import BackButton from './BackButton'
import './EmployeesPanel.css'

type Person = { id: string; bitrix_id: number; name: string; position?: string | null; photo_url?: string | null; departments: string[]; head_departments: string[]; local_role: string; effective_role: string; active: boolean; score: number; in_learning: number; last_at?: string | null }
type Department = { id: number; title: string; parent_id: number | null; head_bitrix_id?: number | null }
type Summary = { employees: Person[]; departments: Department[]; totals: { employees: number; heads: number; learning: number; points: number } }
type Event = { id: string; at: string; type: string; title: string; reason?: string; actor?: string; status?: string }
type Detail = { employee: Person; head_departments: string[]; access: { id: string; type: string; title: string; source: string; department?: string }[]; accessible_articles: number; assignments: { id: string; title: string; target_type: string; status: string; assigned_at: string; completed_at: string | null }[]; activity: Event[]; rewards: { id: string; at: string; points: number; title: string }[]; points: number }
type Tab = 'overview' | 'access' | 'learning' | 'activity' | 'points'
const labels: Record<Tab, string> = { overview: 'Обзор', access: 'Доступ', learning: 'Обучение', activity: 'Активность', points: 'Баллы' }
const eventLabels: Record<string, string> = { view_material: 'Открыт материал', test_attempt: 'Попытка теста', assigned: 'Назначено обучение', completed: 'Завершено обучение', exempted: 'Освобождён от обучения', review_accepted: 'Ответ принят', review_rejected: 'Ответ возвращён' }
const roleLabels: Record<string, string> = { employee: 'Пользователь', teacher: 'Преподаватель', editor: 'Редактор', admin: 'Администратор', developer: 'Разработчик' }
const sourceLabels: Record<string, string> = { employee: 'Лично', department: 'Через отдел', subdepartment: 'Через родительский отдел', department_head: 'Как руководителю' }
const fmt = (date: string) => new Date(date).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function Avatar({ person }: { person: Pick<Person, 'name' | 'photo_url'> }) {
  return <span className="emp-avatar">{person.photo_url ? <img src={person.photo_url} alt="" /> : person.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
}
function PointMark({ children }: { children?: React.ReactNode }) { return <span className="emp-point-mark" aria-label="Баллы">Б{children}</span> }
function Metric({ icon: Icon, label, value, hint, onClick }: { icon: LucideIcon; label: string; value: number; hint?: string; onClick?: () => void }) {
  const content = <><span className="emp-metric-icon"><Icon size={20} /></span><span className="emp-metric-copy"><span>{label}</span><strong>{value.toLocaleString('ru-RU')}</strong>{hint && <small>{hint}</small>}</span></>
  return onClick ? <button className="emp-metric" type="button" onClick={onClick}>{content}<span className="emp-metric-cue">Открыть</span></button> : <div className="emp-metric">{content}</div>
}
function Filter({ label, value, onChange, options, disabled = false }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; title: string }[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  return <div className="emp-filter" ref={root}><button type="button" aria-label={label} aria-expanded={open} aria-haspopup="listbox" disabled={disabled} onClick={() => setOpen(current => !current)}><span>{options.find(option => option.value === value)?.title || label}</span><ChevronDown size={15} aria-hidden="true" /></button>{open && <div className="emp-filter-menu" role="listbox" aria-label={label}>{options.map(option => <button type="button" role="option" aria-selected={value === option.value} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>{option.title}</button>)}</div>}</div>
}
function Panel({ title, action, children, className = '' }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`emp-panel ${className}`}><div className="emp-panel-head"><h2>{title}</h2>{action}</div>{children}</section>
}
function EventList({ events }: { events: Event[] }) {
  return events.length ? <div className="emp-events">{events.map(event => <div className="emp-event" key={event.id}><span className="emp-event-dot"><Activity size={15} /></span><div><strong>{eventLabels[event.type] || event.type}</strong><p>{event.title}</p><small>{fmt(event.at)}{event.actor && ` · ${event.actor}`}{event.reason && ` · ${event.reason}`}</small></div></div>)}</div> : <p className="emp-empty">За выбранный период действий нет.</p>
}

function OrgTree({ departments, people, onChooseDepartment, onChoosePerson }: { departments: Department[]; people: Person[]; onChooseDepartment: (id: number) => void; onChoosePerson: (person: Person) => void }) {
  const byId = new Map(departments.map(row => [row.id, row]))
  const roots = departments.filter(row => row.parent_id === null || !byId.has(row.parent_id))
  const [focusedId, setFocusedId] = useState(roots[0]?.id ?? 0)
  const [expanded, setExpanded] = useState(true)
  const [search, setSearch] = useState('')
  const focused = byId.get(focusedId) || roots[0]
  if (!focused) return <p className="emp-empty">Отделы появятся после синхронизации с Битрикс24.</p>
  const childrenOf = (id: number) => departments.filter(row => row.parent_id === id)
  const path: Department[] = []
  let cursor: Department | undefined = focused
  const visited = new Set<number>()
  while (cursor && !visited.has(cursor.id)) { path.unshift(cursor); visited.add(cursor.id); cursor = cursor.parent_id === null ? undefined : byId.get(cursor.parent_id) }
  const levels = path.map(row => row.parent_id === null || !byId.has(row.parent_id) ? roots : childrenOf(row.parent_id))
  if (expanded && childrenOf(focused.id).length) levels.push(childrenOf(focused.id))
  const head = people.find(person => person.bitrix_id === focused.head_bitrix_id)
  const members = people.filter(person => person.departments.includes(focused.title))
  const filtered = members.filter(person => person.id !== head?.id && `${person.name} ${person.position || ''}`.toLocaleLowerCase('ru').includes(search.toLocaleLowerCase('ru')))
  const select = (row: Department) => { setFocusedId(row.id); setExpanded(true); setSearch('') }
  return <div className="emp-org-layout"><div className="emp-org-canvas" aria-label="Дерево отделов"><div className="emp-org-levels">{levels.map((level, index) => <div className="emp-org-level" key={`${index}:${level.map(row => row.id).join('-')}`}><div className="emp-org-connector" aria-hidden="true" /><div className="emp-org-siblings">{level.map(row => { const manager = people.find(person => person.bitrix_id === row.head_bitrix_id); const staff = people.filter(person => person.departments.includes(row.title)); const childCount = childrenOf(row.id).length; return <div className={`emp-org-card${focused.id === row.id ? ' is-selected' : ''}${path.some(item => item.id === row.id) ? ' is-path' : ''}`} key={row.id}><button className="emp-org-card-main" type="button" aria-label={`Выбрать отдел ${row.title}`} aria-pressed={focused.id === row.id} onClick={() => select(row)}><span className="emp-org-card-title"><FolderOpen size={17} />{row.title}</span><span className="emp-org-card-manager">{manager ? <><Avatar person={manager} /><span><small>Руководитель</small><strong>{manager.name}</strong></span></> : <small>Руководитель не назначен</small>}</span><span className="emp-org-card-staff">{staff.length} сотрудников</span></button><button type="button" className="emp-org-card-footer" aria-label={`${childCount ? `${expanded && focused.id === row.id ? 'Свернуть' : 'Показать'} подотделы` : 'Открыть отдел'} ${row.title}`} aria-expanded={focused.id === row.id && expanded} onClick={() => { if (focused.id === row.id) setExpanded(value => !value); else select(row) }}>{childCount ? `${childCount} ${childCount === 1 ? 'подотдел' : childCount < 5 ? 'подотдела' : 'подотделов'}` : 'Открыть отдел'}{childCount > 0 && <ChevronDown size={14} />}</button></div> })}</div></div>)}</div></div><aside className="emp-org-details"><div className="emp-org-details-head"><span className="emp-row-icon"><FolderOpen size={20} /></span><div><small>Выбранный отдел</small><h2>{focused.title}</h2></div></div><div className="emp-org-details-count">{members.length} сотрудников · {childrenOf(focused.id).length} подотделов</div><label className="emp-search emp-org-search"><Search size={18} /><input placeholder="Найти сотрудника" aria-label="Поиск по отделу" value={search} onChange={event => setSearch(event.target.value)} /></label><div className="emp-org-members"><h3>Руководитель</h3>{head ? <button type="button" onClick={() => onChoosePerson(head)}><Avatar person={head} /><span><strong>{head.name}</strong><small>{head.position || 'Руководитель отдела'}</small></span></button> : <p>Не назначен в Битрикс24</p>}<h3>Сотрудники <span>{filtered.length}</span></h3>{filtered.map(person => <button type="button" key={person.id} onClick={() => onChoosePerson(person)}><Avatar person={person} /><span><strong>{person.name}</strong><small>{person.position || 'Должность не указана'}</small></span></button>)}{filtered.length === 0 && <p>Сотрудники не найдены.</p>}</div><button className="emp-secondary emp-org-open-list" type="button" onClick={() => onChooseDepartment(focused.id)}>Показать в списке сотрудников</button></aside></div>
}

export default function EmployeesPanel({ onRoleChange, onOpenKnowledge, onOpenCourse, canManageRoles, currentUserId }: { onRoleChange: (person: Person, role: string) => Promise<void>; onOpenKnowledge: (id: string, type: string) => void; onOpenCourse: (id: string) => void; canManageRoles: boolean; currentUserId: string }) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [selected, setSelected] = useState<Person | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [tab, setTab] = useState<Tab>('overview')
  const [ranking, setRanking] = useState(false)
  const [orgOpen, setOrgOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState('all')
  const [source, setSource] = useState('')
  const [eventType, setEventType] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fetch(`/education-next/api/admin/employees/insights?period=${period}`, { credentials: 'include' }).then(response => { if (!response.ok) throw Error(`Не удалось загрузить сотрудников (${response.status})`); return response.json() as Promise<Summary> }).then(data => { if (active) setSummary(data) }).catch(cause => { if (active) setError(String(cause)) })
    return () => { active = false }
  }, [period])
  useEffect(() => {
    if (!selected) return
    let active = true
    setDetail(null)
    fetch(`/education-next/api/admin/employees/${selected.id}/insights?period=${period}`, { credentials: 'include' }).then(response => { if (!response.ok) throw Error(`Не удалось открыть карточку (${response.status})`); return response.json() as Promise<Detail> }).then(data => { if (active) setDetail(data) }).catch(cause => { if (active) setError(String(cause)) })
    return () => { active = false }
  }, [selected, period])
  const rows = useMemo(() => (summary?.employees || []).filter(person =>
    (!search || `${person.name} ${person.position || ''}`.toLocaleLowerCase('ru').includes(search.toLocaleLowerCase('ru'))) &&
    (!department || person.departments.some(value => summary?.departments.find(row => String(row.id) === department)?.title === value)) &&
    (!role || person.effective_role === role) && (!status || (status === 'active') === person.active)), [summary, search, department, role, status])
  const ranked = summary?.employees || []
  const activeAssignments = detail?.assignments.filter(row => row.status !== 'cancelled' && row.status !== 'exempted') || []
  const completed = activeAssignments.filter(row => row.status === 'completed').length
  const filteredEvents = detail?.activity.filter(event => !eventType || event.type === eventType) || []
  const departmentOptions = [{ value: '', title: 'Все отделы' }, ...(summary?.departments || []).map(row => ({ value: String(row.id), title: row.title }))]
  const periodOptions = [{ value: 'all', title: 'Всё время' }, { value: '30d', title: '30 дней' }, { value: '90d', title: '90 дней' }]
  return <div className="emp-screen">
    {error && <p className="error" role="alert">{error}</p>}
    {!summary ? <p className="emp-empty">Загружаем сотрудников…</p> : selected ? <>
      <BackButton label="Назад" onClick={() => { setSelected(null); setDetail(null); setTab('overview') }} />
      <div className="emp-person-hero"><Avatar person={selected} /><div className="emp-person-title"><h1>{selected.name}</h1>{selected.position && <span className="emp-position"><ShieldCheck size={15} />{selected.position}</span>}<div className="emp-person-tags"><span>{selected.departments.join(' · ') || 'Без отдела'}</span>{selected.head_departments.length > 0 && <span>Руководитель отдела</span>}</div></div><div className="emp-role"><span>Роль в приложении</span><Filter label="Роль сотрудника" value={selected.bitrix_id === 36 ? 'developer' : selected.local_role} disabled={!canManageRoles || selected.id === currentUserId || selected.bitrix_id === 36} onChange={async value => { await onRoleChange(selected, value); setSelected(null) }} options={[...Object.entries(roleLabels).filter(([value]) => value !== 'developer' || selected.bitrix_id === 36).map(([value, title]) => ({ value, title }))]} /></div></div>
      <div className="emp-tabs" role="tablist" aria-label="Карточка сотрудника">{(Object.keys(labels) as Tab[]).map(key => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{labels[key]}</button>)}</div>
      {!detail ? <p className="emp-empty">Загружаем карточку…</p> : <>
        {tab === 'overview' && <><div className="emp-metrics"><Metric icon={FolderOpen} label="Доступно в базе" value={detail.accessible_articles} onClick={() => setTab('access')} /><Metric icon={ClipboardList} label="Назначено" value={activeAssignments.length} onClick={() => setTab('learning')} /><Metric icon={BookOpenCheck} label="Пройдено" value={completed} onClick={() => setTab('learning')} /><Metric icon={Award} label="Баллы за тесты" value={detail.points} onClick={() => setTab('points')} /></div><div className="emp-columns"><Panel title="Сейчас в обучении" action={<button className="emp-link" onClick={() => setTab('learning')}>Все назначения</button>}>{activeAssignments.slice(0, 3).map(row => <div className="emp-compact-row" key={row.id}><GraduationCap size={19} /><div><strong>{row.title}</strong><small>{row.status === 'completed' ? 'Завершено' : 'В обучении'}</small></div></div>)}{activeAssignments.length === 0 && <p className="emp-empty">Пока нет назначений.</p>}</Panel><Panel title="Последние события" action={<button className="emp-link" onClick={() => setTab('activity')}>Вся активность</button>}><EventList events={detail.activity.slice(0, 3)} /></Panel></div></>}
        {tab === 'access' && <div className="emp-columns"><Panel title="Доступ к Базе знаний" action={<Filter label="Источник" value={source} onChange={setSource} options={[{ value: '', title: 'Все источники' }, ...Object.entries(sourceLabels).map(([value, title]) => ({ value, title }))]} />}>{detail.access.filter(row => !source || row.source === source).map(row => <div className="emp-access-row" key={`${row.type}:${row.id}:${row.source}`}><span className="emp-row-icon">{row.type === 'folder' ? <FolderOpen size={19} /> : <FileText size={19} />}</span><div><strong>{row.title}</strong><small>{sourceLabels[row.source] || row.source}{row.department && ` · ${row.department}`}</small></div><button className="emp-link" onClick={() => onOpenKnowledge(row.id, row.type)}>Открыть</button></div>)}{detail.access.length === 0 && <p className="emp-empty">Прямых правил доступа нет.</p>}</Panel><Panel title="Почему доступно"><p className="emp-explain">Материалы открываются лично сотруднику или через его отдел. Доступ через родительский отдел распространяется на подотделы.</p><div className="emp-path"><span><Users size={17} />{selected.name}</span>{selected.departments.map(value => <span key={value}><FolderOpen size={17} />{value}</span>)}{detail.head_departments.map(value => <span key={value}><ShieldCheck size={17} />Руководитель: {value}</span>)}</div></Panel></div>}
        {tab === 'learning' && <Panel title="Курсы и отдельные материалы">{detail.assignments.map(row => <div className="emp-access-row" key={row.id}><span className="emp-row-icon"><GraduationCap size={19} /></span><div><strong>{row.title}</strong><small>{row.target_type === 'course' ? 'Курс' : 'Отдельный материал'} · {row.status === 'completed' ? 'Завершено' : row.status === 'exempted' ? 'Освобождён' : 'В обучении'} · {fmt(row.assigned_at)}</small></div><button className="emp-link" onClick={() => onOpenCourse(row.id)}>Карточка</button></div>)}{detail.assignments.length === 0 && <p className="emp-empty">Назначений пока нет.</p>}</Panel>}
        {tab === 'activity' && <Panel title="История действий" action={<div className="emp-filter-row"><Filter label="Период" value={period} onChange={setPeriod} options={periodOptions} /><Filter label="Тип события" value={eventType} onChange={setEventType} options={[{ value: '', title: 'Все события' }, ...Object.entries(eventLabels).map(([value, title]) => ({ value, title }))]} /></div>}><EventList events={filteredEvents} /></Panel>}
        {tab === 'points' && <><div className="emp-metrics"><Metric icon={Award} label="Баллы за тесты" value={detail.points} /><Metric icon={BookOpenCheck} label="Сдано тестов" value={detail.rewards.length} /><Metric icon={Medal} label="Место в рейтинге" value={ranked.findIndex(row => row.id === selected.id) + 1} onClick={() => { setSelected(null); setRanking(true) }} /></div><div className="emp-columns"><Panel title="История баллов" action={<Filter label="Период" value={period} onChange={setPeriod} options={periodOptions} />}>{detail.rewards.map(row => <div className="emp-reward" key={row.id}><div><strong>{row.title}</strong><small>{fmt(row.at)} · успешная сдача</small></div><b>+{row.points} <PointMark /></b></div>)}{detail.rewards.length === 0 && <p className="emp-empty">Баллы пока не начислялись.</p>}</Panel><Panel title="Рейтинг сотрудников" action={<button className="emp-link" onClick={() => { setSelected(null); setRanking(true) }}>Весь рейтинг</button>}>{ranked.slice(0, 5).map((person, index) => <button className="emp-ranking-row" key={person.id} onClick={() => setSelected(person)}><span>{index + 1}</span><Avatar person={person} /><strong>{person.name}</strong><b>{person.score} <PointMark /></b></button>)}</Panel></div></>}
      </>}
    </> : orgOpen ? <><BackButton label="Назад" onClick={() => setOrgOpen(false)} /><div className="emp-title-line"><h1>Оргструктура</h1></div><OrgTree departments={summary.departments} people={summary.employees} onChooseDepartment={id => { setDepartment(String(id)); setOrgOpen(false) }} onChoosePerson={person => setSelected(person)} /></> : <><div className="emp-title-line"><h1>Сотрудники</h1><button className="emp-secondary" onClick={() => setOrgOpen(true)}><Users size={17} /> Оргструктура</button></div><div className="emp-metrics"><Metric icon={Users} label="Сотрудники" value={summary.totals.employees} hint="В каталоге" /><Metric icon={ShieldCheck} label="Руководители" value={summary.totals.heads} hint="По оргструктуре" /><Metric icon={GraduationCap} label="В обучении" value={summary.totals.learning} hint="Есть назначения" /><Metric icon={Award} label="Баллы за тесты" value={summary.totals.points} hint="Всего начислено" onClick={() => setRanking(true)} /></div><div className="emp-toolbar"><label className="emp-search"><Search size={19} /><input placeholder="Имя или должность" aria-label="Поиск сотрудников" value={search} onChange={event => setSearch(event.target.value)} /></label><Filter label="Период" value={period} onChange={setPeriod} options={periodOptions} /><Filter label="Отдел" value={department} onChange={setDepartment} options={departmentOptions} /><Filter label="Роль" value={role} onChange={setRole} options={[{ value: '', title: 'Все роли' }, ...Object.entries(roleLabels).map(([value, title]) => ({ value, title }))]} /><Filter label="Статус" value={status} onChange={setStatus} options={[{ value: '', title: 'Все статусы' }, { value: 'active', title: 'Активные' }, { value: 'inactive', title: 'Неактивные' }]} /><div className="emp-segment"><button aria-pressed={!ranking} onClick={() => setRanking(false)}>Сотрудники</button><button aria-pressed={ranking} onClick={() => setRanking(true)}>Рейтинг</button></div></div><div className="emp-switch-content" key={ranking ? 'ranking' : 'list'}>{ranking ? <Panel title="Топ сотрудников">{rows.map(person => <button className="emp-ranking-row" key={person.id} onClick={() => setSelected(person)}><span>{ranked.findIndex(row => row.id === person.id) + 1}</span><Avatar person={person} /><strong>{person.name}</strong><b>{person.score} <PointMark /></b></button>)}</Panel> : <div className="emp-list"><div className="emp-list-head"><span>Сотрудник</span><span>Отдел и должность</span><span>Роль</span><span>Баллы</span><span>Последнее</span></div>{rows.map(person => <button className="emp-list-row" key={person.id} onClick={() => setSelected(person)}><span className="emp-person-cell"><Avatar person={person} /><strong>{person.name}</strong></span><span><strong>{person.departments.join(', ') || 'Без отдела'}</strong>{person.position && <small>{person.position}</small>}</span><span className="emp-role-pill">{roleLabels[person.effective_role]}</span><span className="emp-score">{person.score} <PointMark /></span><span className="emp-open">{person.last_at ? fmt(person.last_at) : '—'}</span></button>)}{rows.length === 0 && <p className="emp-empty">По этим условиям сотрудников нет.</p>}</div>}</div></>}
  </div>
}



