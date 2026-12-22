import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpenCheck, CalendarDays, Check, ClipboardList, Clock3, FileText, Search, SlidersHorizontal, UserRound } from 'lucide-react'
import GlassSelect from './GlassSelect'
import AttemptAnswers from './AttemptAnswers'
import DateTimeField from './DateTimeField'

type Context = 'materials' | 'courses'
type Group = 'targets' | 'employees'
type Row = { id: string; campaign_id: string; target_id: string; target_type: string;
  target_title: string; campaign_title: string; employee_id: string; employee_name: string;
  bitrix_id: number; position: string | null; photo_url: string | null;
  revision_number: number | null; revision_date: string | null; status: string;
  assigned_at: string; completed_at: string | null; due_at: string | null;
  snapshot_available: boolean; assigned: number; completed: number; exempted: number;
  latest_completed_at: string | null }
type Page<T> = { rows: T[]; total: number; offset: number; limit: number }
type Summary = { assigned: number; completed: number; employees: number; targets: number }
type Overview = Page<Row> & { summary: Summary }
type Attempt = { id: string; attempt_no: number; status: string; correct_count: number | null;
  auto_count: number | null; reward_points: number; started_at: string; submitted_at: string | null;
  review_id: string | null }
type Section = { id: string; title: string; items: { id: string; title: string; kind: string; required: boolean;
  completed_at: string | null }[] }
type Detail = Row & { confirmation_method: string | null; sections: Section[]; attempts: Attempt[];
  history: { action: string; reason: string; actor_name: string | null; occurred_at: string }[];
  review_decisions: { question: string; decision: string; comment: string; reviewer_name: string | null; created_at: string }[] }

const api = '/education-next/api/admin/review-center/statistics'
const statusNames: Record<string, string> = { completed: 'Завершено', not_started: 'Не приступил',
  in_progress: 'В процессе', pending_review: 'Ждёт проверки', returned: 'Возвращено',
  exempted: 'Освобождён', cancelled: 'Отменено' }
const methodNames: Record<string, string> = { button: 'Подтверждение ознакомления',
  test: 'Тест', manual: 'Подтверждено вручную' }
const actionNames: Record<string, string> = { confirm_complete: 'Подтверждено вручную',
  exempt: 'Освобождён', change_due_at: 'Изменён срок', remind: 'Напоминание',
  return: 'Возвращено на доработку' }
const formatDate = (value: string | null, withTime = false) => value
  ? new Date(value).toLocaleString('ru-RU', withTime
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

async function load<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { credentials: 'include', signal })
  if (!response.ok) throw new Error(`Не удалось загрузить историю (${response.status}).`)
  return response.json() as Promise<T>
}

function Avatar({ row }: { row: Row | Detail }) {
  return <span className="review-stat-avatar" aria-hidden="true">{row.photo_url
    ? <img src={row.photo_url} alt="" /> : <UserRound size={20} />}</span>
}

export default function ReviewStatistics({ context, onActive, revision = 0 }: {
  context: Context; onActive: () => void; revision?: number
}) {
  const [group, setGroup] = useState<Group>('targets')
  const [answersAttemptId, setAnswersAttemptId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [offset, setOffset] = useState(0)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [selected, setSelected] = useState<Row | null>(null)
  const [assignments, setAssignments] = useState<Page<Row> | null>(null)
  const [assignmentOffset, setAssignmentOffset] = useState(0)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [localRevision, setLocalRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ context, group, search, limit: '30', offset: String(offset) })
      if (status) params.set('status', status)
      if (from) params.set('date_from', new Date(`${from}T00:00:00`).toISOString())
      if (to) params.set('date_to', new Date(`${to}T23:59:59`).toISOString())
      setOverview(null)
      load<Overview>(`${api}?${params}`, controller.signal).then(data => { setOverview(data); setError('') })
        .catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
    }, search ? 220 : 0)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [context, group, search, status, from, to, offset, revision, localRevision])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    const params = new URLSearchParams({ context, limit: '50', offset: String(assignmentOffset) })
    if (group === 'targets') { params.set('target_id', selected.target_id); params.set('target_type', selected.target_type) }
    else params.set('employee_id', selected.employee_id)
    load<Page<Row>>(`${api}/assignments?${params}`, controller.signal)
      .then(data => { setAssignments(data); setError('') })
      .catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
    return () => controller.abort()
  }, [context, group, selected, assignmentOffset, revision, localRevision])

  useEffect(() => {
    if (!detailId) return
    const controller = new AbortController()
    load<Detail>(`${api}/assignments/${detailId}`, controller.signal)
      .then(data => { setDetail(data); setError('') })
      .catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
    return () => controller.abort()
  }, [detailId, revision, localRevision])

  function chooseGroup(value: Group) { setGroup(value); setSelected(null); setAssignments(null); setDetailId(null); setDetail(null); setOffset(0) }
  function reset() { setSearch(''); setStatus(''); setFrom(''); setTo(''); setOffset(0); setSelected(null); setAssignments(null); setDetailId(null); setDetail(null) }
  const title = context === 'courses' ? 'Курсы' : 'Документы и материалы'

  return <div className="review-statistics">
    <div className="review-view-switches"><div className="review-campaign-scope" aria-label="Режим Центра проверок">
      <button onClick={onActive}>Активные</button><button className="active" aria-current="page">Статистика</button>
    </div><div className="review-group-tabs" aria-label="Группировка истории">
      <button className={group === 'targets' ? 'active' : ''} onClick={() => chooseGroup('targets')}>{context === 'courses' ? 'По курсам' : 'По документам'}</button>
      <button className={group === 'employees' ? 'active' : ''} onClick={() => chooseGroup('employees')}>По сотрудникам</button>
    </div></div>
    <div className="review-stat-heading"><div><span className="review-stat-eyebrow">История прохождения</span>
      <h2>Статистика · {title}</h2><p>Все запущенные назначения и подтверждения, включая завершённые в действующих кампаниях.</p></div>
      <div className="review-stat-heading-icon">{context === 'courses' ? <BookOpenCheck /> : <FileText />}</div></div>
    <div className="review-filter-layout"><div className="review-filter-toolbar">
      <label className="review-stat-search"><Search size={18} /><input aria-label="Поиск по истории" placeholder="Документ, курс или сотрудник" value={search} onChange={event => { setSearch(event.target.value); setOffset(0) }} /></label>
      <button className="review-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="review-stat-filter-panel" onClick={() => setFiltersOpen(value => !value)}><SlidersHorizontal size={18} aria-hidden="true" />Фильтры{[status, from, to].filter(Boolean).length > 0 && <span className="review-filter-count">{[status, from, to].filter(Boolean).length}</span>}</button>
    </div>
    <div id="review-stat-filter-panel" className={`review-filter-panel review-stat-filters${filtersOpen ? ' is-open' : ''}`} inert={!filtersOpen} aria-hidden={!filtersOpen}>
      <GlassSelect aria-label="Статус истории" value={status} onChange={event => { setStatus(event.target.value); setOffset(0) }}>
        <option value="">Все статусы</option>{Object.entries(statusNames).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </GlassSelect>
      <DateTimeField label="Назначено от" placeholder="Назначено от" value={from} onChange={value => { setFrom(value); setOffset(0) }} />
      <DateTimeField label="Назначено до" placeholder="Назначено до" value={to} onChange={value => { setTo(value); setOffset(0) }} />
      <div className="review-filter-panel-actions"><button className="review-stat-reset" onClick={reset}>Сбросить фильтры</button><button type="button" onClick={() => setFiltersOpen(false)}>Показать результаты</button></div>
    </div></div>
    {error && <div role="alert" className="error">{error}</div>}
    {overview && <div className="review-stat-summary" aria-label="Сводка истории">
      <div><span>Назначений</span><strong>{overview.summary.assigned}</strong></div>
      <div><span>Завершено</span><strong>{overview.summary.completed}</strong></div>
      <div><span>Сотрудников</span><strong>{overview.summary.employees}</strong></div>
      <div><span>{context === 'courses' ? 'Курсов' : 'Материалов'}</span><strong>{overview.summary.targets}</strong></div>
    </div>}
    {detailId ? <section className="review-stat-panel">
      <button className="review-stat-back" onClick={() => { setDetailId(null); setDetail(null) }}><ArrowLeft size={17} /> К списку назначений</button>
      {!detail ? <p role="status">Загружаем карточку…</p> : <>
        <div className="review-stat-evidence-head"><div className="review-stat-evidence-person"><Avatar row={detail} /><div><span>Карточка подтверждения</span><h2>{detail.employee_name}</h2><p>{detail.position || `Битрикс24 #${detail.bitrix_id}`}</p></div></div>
          <span className={`review-stat-badge ${detail.status === 'completed' ? 'is-complete' : ''}`} data-status={detail.status}>{statusNames[detail.status] || detail.status}</span></div>
        <div className="review-stat-evidence-target"><span>{context === 'courses' ? 'Курс' : 'Материал'}</span><h3>{detail.target_title}</h3>
          {detail.revision_number && <p>Редакция № {detail.revision_number}{detail.revision_date ? ` · ${formatDate(detail.revision_date)}` : ''}</p>}</div>
        <div className="review-stat-facts">
          <div><CalendarDays size={17} /><span>Назначено</span><strong>{formatDate(detail.assigned_at, true)}</strong></div>
          <div><Check size={17} /><span>Завершено</span><strong>{formatDate(detail.completed_at, true)}</strong></div>
          <div><Clock3 size={17} /><span>Срок</span><strong>{formatDate(detail.due_at, true)}</strong></div>
          <div><ClipboardList size={17} /><span>Способ</span><strong>{detail.confirmation_method ? methodNames[detail.confirmation_method] || detail.confirmation_method : 'Пока нет'}</strong></div>
        </div>
        {!detail.snapshot_available && <p className="review-stat-note">Это старое назначение: снимок названия и состава на момент назначения не сохранился. Показаны доступные записи истории.</p>}
        {detail.sections.length > 0 && <div className="review-stat-section"><h3>Программа на момент назначения</h3>{detail.sections.map(section => <div key={section.id} className="review-stat-course-section"><b>{section.title}</b>{section.items.map(item => <div key={item.id}><span>{item.kind === 'test' ? 'Тест' : 'Статья'} · {item.title}{item.required ? ' · обязательный' : ''}</span><strong>{item.completed_at ? formatDate(item.completed_at, true) : 'Не завершено'}</strong></div>)}</div>)}</div>}
        {detail.attempts.length > 0 && <div className="review-stat-section"><h3>Попытки тестов</h3>{detail.attempts.map(attempt => <div className="review-stat-attempt" key={attempt.id}><div><b>Попытка № {attempt.attempt_no}</b><span>{formatDate(attempt.submitted_at || attempt.started_at, true)} · {attempt.status === 'passed' ? 'Сдан' : attempt.status === 'failed' ? 'Не сдан' : attempt.status === 'in_progress' ? 'В процессе' : 'На проверке'}</span></div><strong>{attempt.correct_count ?? '—'} / {attempt.auto_count ?? '—'}</strong>{attempt.reward_points > 0 && <span>+{attempt.reward_points} баллов</span>}<button onClick={() => setAnswersAttemptId(attempt.id)}>Ответы <ArrowRight size={15} /></button></div>)}</div>}
        {detail.review_decisions.length > 0 && <div className="review-stat-section"><h3>Решения по свободным ответам</h3>{detail.review_decisions.map((decision, index) => <div className="review-stat-event" key={`${decision.created_at}:${index}`}><span>{formatDate(decision.created_at, true)}</span><b>{decision.decision === 'accepted' ? 'Принято' : decision.decision === 'rejected' ? 'Отклонено' : decision.decision}{decision.reviewer_name ? ` · ${decision.reviewer_name}` : ''}</b><p>{decision.question}{decision.comment ? ` · ${decision.comment}` : ''}</p></div>)}</div>}
        {detail.history.length > 0 && <div className="review-stat-section"><h3>История действий</h3>{detail.history.map((action, index) => <div className="review-stat-event" key={`${action.occurred_at}:${index}`}><span>{formatDate(action.occurred_at, true)}</span><b>{actionNames[action.action] || action.action}{action.actor_name ? ` · ${action.actor_name}` : ''}</b>{action.reason && <p>{action.reason}</p>}</div>)}</div>}
      </>}
    </section> : selected ? <section className="review-stat-panel">
      <button className="review-stat-back" onClick={() => { setSelected(null); setAssignments(null); setAssignmentOffset(0) }}><ArrowLeft size={17} /> К статистике</button>
      <div className="review-stat-panel-title"><h2>{group === 'targets' ? selected.target_title : selected.employee_name}</h2>
        <p>{group === 'targets' ? `${selected.completed} завершено из ${selected.assigned} назначений` : 'Все назначения и подтверждения сотрудника'}</p></div>
      {assignments ? <><div className="review-stat-people">{assignments.rows.map(row => <div className="review-stat-person-row" key={row.id}>
        {group === 'targets' ? <Avatar row={row} /> : <span className="review-stat-type-icon">{row.target_type === 'course' ? <BookOpenCheck size={19} /> : <FileText size={19} />}</span>}
        <span className="review-stat-person-copy"><b>{group === 'targets' ? row.employee_name : row.target_title}</b><small>{row.revision_number ? `Редакция № ${row.revision_number} · ` : ''}{formatDate(row.completed_at, true)}{!row.snapshot_available ? ' · без снимка' : ''}</small></span>
        <span className={`review-stat-badge ${row.status === 'completed' ? 'is-complete' : ''}`} data-status={row.status}>{statusNames[row.status] || row.status}</span><button type="button" className="review-open-action" aria-label={`Открыть прохождение: ${group === 'targets' ? row.employee_name : row.target_title}`} onClick={() => { setDetail(null); setDetailId(row.id) }}>Открыть</button></div>)}
        {assignments.rows.length === 0 && <div className="empty">Назначений нет.</div>}</div>
        {assignments.total > 50 && <div className="review-stat-pages"><button disabled={assignmentOffset === 0} onClick={() => { setAssignments(null); setAssignmentOffset(Math.max(0, assignmentOffset - 50)) }}>Назад</button><span>{assignmentOffset + 1}–{Math.min(assignmentOffset + 50, assignments.total)} из {assignments.total}</span><button disabled={assignmentOffset + 50 >= assignments.total} onClick={() => { setAssignments(null); setAssignmentOffset(assignmentOffset + 50) }}>Далее</button></div>}</> : <p role="status">Загружаем назначения…</p>}
    </section> : <section className="review-stat-panel"><div className="review-stat-list-heading"><div><span className="review-stat-eyebrow">{group === 'targets' ? 'По материалам' : 'По сотрудникам'}</span><h3>{group === 'targets' ? title : 'Сотрудники'}</h3></div><span>{overview ? `${overview.total} записей` : 'Загрузка…'}</span></div>
      {overview ? <><div className="review-stat-list">{overview.rows.map(row => <div className="review-stat-list-row" key={group === 'targets' ? `${row.target_type}:${row.target_id}` : row.employee_id}>
        {group === 'employees' ? <Avatar row={row} /> : <span className="review-stat-type-icon">{context === 'courses' ? <BookOpenCheck size={21} /> : <FileText size={21} />}</span>}
        <span className="review-stat-list-copy"><b>{group === 'targets' ? row.target_title : row.employee_name}</b><small>{group === 'targets' && row.revision_number ? `Редакция № ${row.revision_number} · ` : ''}Последнее завершение: {formatDate(row.latest_completed_at)}</small></span>
        <span className="review-stat-list-count"><strong>{row.completed} / {row.assigned}</strong><small>завершено</small></span><button type="button" className="review-open-action" aria-label={`Открыть ${group === 'targets' ? row.target_title : row.employee_name}`} onClick={() => { setSelected(row); setAssignments(null); setAssignmentOffset(0) }}>Открыть</button></div>)}
        {overview.rows.length === 0 && <div className="empty">По заданным условиям записей нет.</div>}</div>
        {overview.total > 30 && <div className="review-stat-pages"><button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 30))}>Назад</button><span>{offset + 1}–{Math.min(offset + 30, overview.total)} из {overview.total}</span><button disabled={offset + 30 >= overview.total} onClick={() => setOffset(offset + 30)}>Далее</button></div>}</> : <p role="status">Загружаем историю…</p>}
    </section>}
    {answersAttemptId && <AttemptAnswers attemptId={answersAttemptId} reviewId={detail?.attempts.find(row => row.id === answersAttemptId)?.review_id} onClose={() => setAnswersAttemptId(null)} onCompleted={() => setLocalRevision(value => value + 1)} />}
  </div>
}
