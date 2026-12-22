import BackButton from './BackButton'
import { appConfirm } from './AppDialog'
import { useEffect, useState } from 'react'
import { BookOpen, CalendarDays, CheckCircle2, Clock3, FileText, HelpCircle, History, Layers3, ShieldCheck, Users } from 'lucide-react'
import AttemptAnswers from './AttemptAnswers'

type Attempt = { id: string; attempt_no: number; course_item_id: string | null; status: string;
  correct_count: number | null; auto_count: number | null; reward_points?: number;
  started_at: string; review_id: string | null }
type History = { id: string; action: string; reason: string; occurred_at: string; details: Record<string, unknown> }
type TimelineEvent = { kind: string; title: string; at: string; actor?: string; reason?: string; method?: string;
  attempt_no?: number; status?: string; correct_count?: number | null; auto_count?: number | null; comment?: string | null }
type Section = { id: string; title: string; items: { id: string; title: string; kind: string;
  required: boolean; completed_at: string | null; status: string; attempt_count: number }[] }
type Detail = { id: string; employee_name: string; bitrix_id: number; campaign_title: string;
  campaign_id: string; reviewer_names: string[]; confirmation_method: string | null;
  has_standalone_test?: boolean;
  department_titles?: string[]; position: string | null; photo_url: string | null;
  target_title: string; target_type: string; status: string; is_overdue: boolean;
  assigned_at: string; due_at: string | null; completed_at: string | null;
  revision_number: number | null; revision_date: string | null;
  course_updated_at?: string | null;
  required_total: number; required_done: number; progress_total: number; progress_done: number; sections: Section[];
  attempts: Attempt[]; history: History[]; events?: TimelineEvent[] }

type Action = 'due' | 'exempt' | 'confirm' | 'attempt' | 'remind'
const root = '/education-next/api/admin'
const labels: Record<Action, string> = {
  due: 'Изменить срок назначения', exempt: 'Освободить от прохождения', confirm: 'Подтвердить прохождение вручную',
  attempt: 'Выдать попытку теста', remind: 'Напомнить о прохождении',
}
const statusNames: Record<string, string> = {
  not_started: 'Не приступил', in_progress: 'В процессе', pending_review: 'Ожидает проверки',
  returned: 'Возвращено', completed: 'Завершено', exempted: 'Освобождён', cancelled: 'Отменено',
}
const confirmationNames: Record<string, string> = {
  manual: 'Подтверждено проверяющим', test: 'Тест сдан', button: 'Подтверждено кнопкой',
}
const attemptNames: Record<string, string> = {
  passed: 'Тест сдан', failed: 'Тест не сдан', in_progress: 'В процессе', pending_review: 'Ожидает проверки',
  returned: 'Возвращена на доработку', expired: 'Время вышло',
}

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString('ru-RU') : '—'
}

export default function ReviewAssignment({ id, onBack, onOpenReview }: {
  id: string; onBack: () => void; onOpenReview: (id: string) => void
}) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [due, setDue] = useState('')
  const [allowanceItemId, setAllowanceItemId] = useState<string | null>(null)
  const [reminderId, setReminderId] = useState('')
  const [busy, setBusy] = useState(false)
  const [answersAttemptId, setAnswersAttemptId] = useState<string | null>(null)
  const pendingReview = detail?.status === 'pending_review'
    ? detail.attempts.find(row => row.review_id)?.review_id : null
  const isClosed = detail ? ['completed', 'exempted', 'cancelled'].includes(detail.status) : false

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${root}/review-center/assignments/${id}`, { credentials: 'include', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(`Не удалось открыть назначение (${response.status}).`)
        return response.json() as Promise<Detail>
      }).then(setDetail).catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
    return () => controller.abort()
  }, [id])

  function choose(next: Action, selectedAttempt: Attempt | null = null, itemId: string | null = null) {
    setAllowanceItemId(itemId || selectedAttempt?.course_item_id || null)
    setAction(next); setReason(''); setDue(''); setError('')
    if (next === 'remind') setReminderId(crypto.randomUUID())
  }

  async function perform() {
    if (!detail || !action || reason.trim().length < 10) return
    const url = action === 'due' ? `/assignments/${id}/due`
      : action === 'exempt' ? `/assignments/${id}/exempt`
      : action === 'confirm' ? `/assignments/${id}/confirm-complete`
      : action === 'remind' ? `/assignments/${id}/remind`
      : allowanceItemId ? `/assignments/${id}/items/${allowanceItemId}/attempt-allowances`
      : `/assignments/${id}/${detail.target_type === 'course_test' ? 'test' : 'revision'}/attempt-allowances`
    if (action === 'due' && !due) return
    if (!await appConfirm(`${labels[action]} для ${detail.employee_name}? Причина будет записана в историю.`)) return
    setBusy(true); setError('')
    try {
      const payload = action === 'due' ? { due_at: new Date(due).toISOString(), reason: reason.trim(), confirmed: true }
        : action === 'attempt' ? { delta: 1, reason: reason.trim(), confirmed: true }
        : action === 'remind' ? { request_id: reminderId, reason: reason.trim(), confirmed: true }
        : { reason: reason.trim(), confirmed: true }
      const response = await fetch(`${root}${url}`, { method: action === 'due' ? 'PUT' : 'POST',
        credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { detail?: string }
        throw new Error(result.detail || `Не удалось выполнить действие (${response.status}).`)
      }
      const refreshed = await fetch(`${root}/review-center/assignments/${id}`, { credentials: 'include' })
      if (!refreshed.ok) throw new Error('Действие выполнено, но карточка не обновилась. Откройте её повторно.')
      setDetail(await refreshed.json() as Detail)
      setAction(null); setReason('')
    } catch (cause) { setError((cause as Error).message) } finally { setBusy(false) }
  }

  return <section className="review-assignment">
    {error && <div className="error" role="alert">{error}</div>}
    {!detail ? <p role="status">Загружаем карточку…</p> : <>
      <BackButton label="Назад к назначениям" onClick={onBack} />
      <div className="heading"><div className="review-person"><span className="review-avatar" aria-hidden="true">{detail.photo_url ? <img src={detail.photo_url} alt="" /> : detail.employee_name.split(' ').map(part => part.slice(0, 1)).slice(0, 2).join('')}</span><div><h2>{detail.employee_name}</h2><p>{[detail.position, detail.department_titles?.join(', ') || `Битрикс24 #${detail.bitrix_id}`, detail.campaign_title].filter(Boolean).join(' · ')}</p></div></div>
        <span className="review-state" data-status={detail.is_overdue && detail.status !== 'completed' ? 'overdue' : detail.status}>{statusNames[detail.status] ?? detail.status}{detail.is_overdue && ' · просрочено'}</span></div>
      <div className="review-detail-grid">
        <div><small><BookOpen size={15} />Материал</small><b>{detail.target_title}{detail.revision_number && ` · редакция № ${detail.revision_number}`}</b></div>
        <div><small><CalendarDays size={15} />Назначено</small><b>{when(detail.assigned_at)}</b></div>
        <div><small><Clock3 size={15} />Срок</small><b>{when(detail.due_at)}</b></div>
        <div><small><CheckCircle2 size={15} />Завершено</small><b>{when(detail.completed_at)}</b></div>
        <div><small><Layers3 size={15} />Кампания</small><b>{detail.campaign_title}</b></div>
        <div><small><Users size={15} />Проверяющие</small><b>{detail.reviewer_names.length ? detail.reviewer_names.join(', ') : 'Не назначены'}</b></div>
        <div><small><ShieldCheck size={15} />Способ подтверждения</small><b>{detail.target_type === 'course' ? (detail.sections.some(section => section.items.some(item => item.kind === 'test')) ? (detail.sections.some(section => section.items.some(item => item.kind === 'article')) ? 'Тест и кнопка «Ознакомился»' : 'Тест') : 'Кнопка «Ознакомился»') : detail.has_standalone_test ? 'Тест' : 'Кнопка «Ознакомился»'}</b><span className="review-confirmation-state">{detail.confirmation_method ? confirmationNames[detail.confirmation_method] || 'Подтверждено' : 'Не подтверждено'}</span></div>
        {detail.target_type === 'course' && <div><small>{detail.required_total ? 'Обязательные элементы' : 'Просмотрено материалов'}</small><b>{detail.progress_done} из {detail.progress_total} · {detail.progress_total ? Math.round(100 * detail.progress_done / detail.progress_total) : 0}%</b></div>}
      </div>
      {detail.sections.length > 0 && <div className="review-course-program"><h3>Программа курса</h3>{detail.sections.map(section =>
        <div key={section.id}><h4>{section.title}</h4>{section.items.map(item => <div key={item.id} className="review-program-item">
          <div><b>{item.kind === 'test' ? 'Тест' : 'Статья'} · {item.title}</b><span>{item.completed_at ? `Завершено ${when(item.completed_at)}` : statusNames[item.status] || item.status}{!item.required && ' · необязательный'}{detail.is_overdue && !item.completed_at && ' · просрочено'}</span></div>
        </div>)}</div>)}</div>}
      <div className="review-detail-actions">{pendingReview
        ? <button className="primary" onClick={() => onOpenReview(pendingReview)}>Проверить ответ</button>
        : !isClosed && <button className="primary" onClick={() => choose('remind')}>Напомнить о прохождении</button>}
        <details className="review-all-actions"><summary>Все действия</summary><div>
          {isClosed && <p className="review-actions-note">Назначение завершено. Доступны история и ответы.</p>}
          <button disabled={isClosed} title={isClosed ? 'Назначение завершено' : undefined} onClick={() => choose('due')}>Изменить срок назначения</button>
          <button disabled={isClosed} title={isClosed ? 'Назначение завершено' : undefined} onClick={() => choose('remind')}>Напомнить о прохождении</button>
          <button disabled={isClosed} title={isClosed ? 'Назначение завершено' : undefined} onClick={() => choose('confirm')}>Подтвердить прохождение вручную</button>
          <button disabled={isClosed} title={isClosed ? 'Назначение завершено' : undefined} onClick={() => choose('exempt')}>Освободить от прохождения</button>
          {detail.has_standalone_test && <button disabled={isClosed} title={isClosed ? 'Назначение завершено' : undefined} onClick={() => choose('attempt')}>Выдать дополнительную попытку теста</button>}
          <button onClick={() => { document.getElementById('review-attempt-history')?.scrollIntoView({ behavior: 'smooth' }); document.querySelector<HTMLDetailsElement>('.review-all-actions')?.removeAttribute('open') }}>История попыток</button>
          <button onClick={() => { document.getElementById('review-assignment-history')?.scrollIntoView({ behavior: 'smooth' }); document.querySelector<HTMLDetailsElement>('.review-all-actions')?.removeAttribute('open') }}>История действий</button>
        </div></details></div>
      {action && <div className="panel review-action-form"><h3>{labels[action]}</h3>
        {action === 'due' && <label>Новый срок<input type="datetime-local" value={due} onChange={event => setDue(event.target.value)} /></label>}
        <label>Причина<textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Не менее 10 символов" /></label>
        <div><button disabled={busy || reason.trim().length < 10 || (action === 'due' && !due)} onClick={() => void perform()}>Подтвердить</button>
          <button disabled={busy} onClick={() => setAction(null)}>Отмена</button></div></div>}
      <section id="review-attempt-history"><h3><HelpCircle size={20} /> Попытки и ответы</h3>{detail.attempts.length ? detail.attempts.map(row =>
        <div className="review-attempt-row" key={row.id}><span className="review-attempt-icon" data-status={row.status} aria-hidden="true">{row.status === 'passed' ? <CheckCircle2 size={20} /> : <HelpCircle size={20} />}</span><div className="review-attempt-content"><div className="review-attempt-main"><b>Попытка № {row.attempt_no}</b><span className="review-attempt-status" data-status={row.status}>{attemptNames[row.status] || row.status}</span></div><span>{row.correct_count !== null && row.auto_count !== null ? `Верных ответов: ${row.correct_count} из ${row.auto_count}` : 'Результат ожидается'}{row.reward_points ? ` · +${row.reward_points} баллов` : ''}</span>
          <span className="review-attempt-date"><Clock3 size={14} aria-hidden="true" />Начата: {when(row.started_at)}</span></div><button className="review-open-action" onClick={() => setAnswersAttemptId(row.id)}>Посмотреть ответы</button>
          {!isClosed && <button onClick={() => choose('attempt', row)}>Выдать попытку</button>}</div>) : <div className="review-empty-state"><HelpCircle size={34} /><p>Попыток пока нет.</p></div>}</section>
      <section id="review-assignment-history"><h3><History size={20} /> История прохождения и действий</h3>{detail.events?.length ? <div className="review-event-timeline">{detail.events.map((row, index) => {
        const label = ({ assigned: 'Назначено', view_material: 'Открыт материал', material_completed: 'Материал завершён', revision_acknowledged: 'Редакция подтверждена', test_started: 'Начат тест', test_submitted: row.status === 'passed' ? 'Тест сдан' : row.status === 'failed' ? 'Тест не сдан' : 'Ответы отправлены', completed: 'Назначение завершено', change_due: 'Изменён срок', remind: 'Отправлено напоминание', exempt: 'Освобождён от прохождения', restore: 'Возвращён к изучению', confirm_complete: 'Подтверждено вручную', add_recipient: 'Добавлен в назначение', review_claim: 'Проверяющий взял тест в работу', review_complete_passed: 'Проверка завершена: ответ принят', review_return_answer_correction: 'Тест возвращён на исправление', review_return_full_retake: 'Тест возвращён на повторное прохождение', review_decision_accepted: 'Свободный ответ принят', review_decision_rejected: 'Свободный ответ возвращён' } as Record<string, string>)[row.kind] || row.kind
        return <div className="review-event" key={`${row.at}:${index}`}><span className="review-event-dot" aria-hidden="true"><History size={15} /></span><div><b>{label}</b>{row.title && row.title !== label && !row.kind.startsWith('review_') && <p>{row.title}</p>}{row.attempt_no && <small>Попытка № {row.attempt_no}{row.correct_count != null && row.auto_count != null ? ` · ${row.correct_count} из ${row.auto_count} верно` : ''}</small>}{row.actor && row.kind !== 'view_material' && <small>{row.actor}</small>}{row.comment && <p>Комментарий: {row.comment}</p>}{row.reason && <small>{row.reason}</small>}</div><time dateTime={row.at}>{when(row.at)}</time></div>
      })}</div> : <div className="review-empty-state"><FileText size={34} /><p>Действий пока нет.</p></div>}</section>
      {answersAttemptId && <AttemptAnswers attemptId={answersAttemptId} reviewId={detail.attempts.find(row => row.id === answersAttemptId)?.review_id} onClose={() => setAnswersAttemptId(null)} onCompleted={() => { void fetch(`${root}/review-center/assignments/${id}`, { credentials: 'include' }).then(response => response.json() as Promise<Detail>).then(setDetail).catch(() => {}) }} />}
    </>}
  </section>
}
