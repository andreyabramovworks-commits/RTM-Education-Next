import GlassSelect from './GlassSelect'
import BackButton from './BackButton'
import DateTimeField from './DateTimeField'
import { appConfirm, appPrompt } from './AppDialog'
import { useEffect, useState } from 'react'
import { Bell, Check, Search, X } from 'lucide-react'
import ReviewAssignment from './ReviewAssignment'
import ReviewPanel from './ReviewPanel'

type Person = { bitrix_id: number; name: string; can_review: boolean; photo_url?: string | null }
type SavedDraft = Campaign & { selected_people: Person[]; reviewer_people: Person[];
  department_ids: number[]; include_subdepartments: boolean; due_at: string | null;
  notify_enabled: boolean; task_enabled: boolean; task_title: string; task_description: string }
type Department = { id: number; parent_id: number | null; title: string }
export type Campaign = { id: string; target_id?: string; title: string; status: string; recipient_count: number;
  include_new_employees?: boolean; has_department_rule?: boolean }
type Assignment = { id: string; employee_name: string; employee_bitrix_id: number; photo_url?: string | null; status: string; due_at: string | null; is_overdue: boolean }
const assignmentStatus: Record<string, string> = { not_started: 'Не приступил', in_progress: 'В процессе', completed: 'Завершено', awaiting_review: 'Ждёт проверки', returned: 'Возвращено на доработку', exempted: 'Освобождён', cancelled: 'Отменено', overdue: 'Просрочено' }
type Delivery = { jobs: { id: string; employee_name: string; kind: string; status: string; attempts: number; last_error: string | null; external_id: string | null }[]; counts: Record<string, number> }
type CampaignPreview = { recipient_count: number; example_recipient: string; due_at: string | null;
  relative_due_is_estimate: boolean; task_title: string | null; task_description: string | null;
  duplicates_excluded: number; duplicate_recipients: string[]; inactive_excluded: { bitrix_id: number; name: string }[];
  recipients: { bitrix_id: number; name: string; source: 'individual' | 'department';
    due_at: string | null; task_title: string | null; task_description: string | null }[] }
const api = '/education-next/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string | { msg?: string }[] } | null
    const detail = body?.detail
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map(item => item.msg).filter(Boolean).join('; ') : `Не удалось выполнить действие (${response.status}).`)
  }
  return response.json() as Promise<T>
}

function RecipientPreview({ preview }: { preview: CampaignPreview }) {
  return <details className="recipient-preview"><summary>Все получатели и задачи ({preview.recipient_count})</summary>
    <p>Повторных назначений исключено: {preview.duplicates_excluded || 0}{preview.duplicate_recipients?.length ? ` (${preview.duplicate_recipients.join(', ')})` : ''}.{preview.relative_due_is_estimate ? ' Срок рассчитан для предпросмотра и уточнится при запуске.' : ''}</p>
    <p>Неактивных сотрудников отдела исключено: {preview.inactive_excluded?.length || 0}{preview.inactive_excluded?.length ? ` (${preview.inactive_excluded.map(person => person.name).join(', ')})` : ''}.</p>
    <div className="table"><table><thead><tr><th>Сотрудник</th><th>Источник</th><th>Срок</th><th>Задача Bitrix24</th></tr></thead>
      <tbody>{(preview.recipients || []).map(recipient => <tr key={recipient.bitrix_id}><td>{recipient.name} <small>#{recipient.bitrix_id}</small></td>
        <td>{recipient.source === 'individual' ? 'Личный выбор' : 'Подразделение'}</td>
        <td>{recipient.due_at ? new Date(recipient.due_at).toLocaleString('ru-RU') : '—'}</td>
        <td>{recipient.task_title ? <><strong>{recipient.task_title}</strong><p>{recipient.task_description}</p></> : 'Выключена'}</td></tr>)}</tbody>
    </table></div>
  </details>
}

function PersonAvatar({ person }: { person: Person }) {
  return <span className="campaign-avatar">{person.photo_url ? <img src={person.photo_url} alt="" /> : person.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
}

export default function CampaignWizard({ targetType = 'course', targetId, targetTitle, initialCampaign, onBack }: {
  targetType?: 'course' | 'course_article' | 'course_test' | 'article_revision'; targetId: string; targetTitle: string;
  initialCampaign?: Campaign | null; onBack: () => void
}) {
  const [search, setSearch] = useState('')
  const [people, setPeople] = useState<Person[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [selectedDepartments, setSelectedDepartments] = useState<number[]>([])
  const [includeSubdepartments, setIncludeSubdepartments] = useState(false)
  const [includeNewEmployees, setIncludeNewEmployees] = useState(false)
  const [selected, setSelected] = useState<Person[]>([])
  const [reviewers, setReviewers] = useState<Person[]>([])
  const [absolute, setAbsolute] = useState('')
  const [notify, setNotify] = useState(false)
  const [task, setTask] = useState(false)
  const [taskTitle, setTaskTitle] = useState(targetType === 'course'
    ? 'Пройти курс «{course}» — {name}' : 'Изучить материал «{course}» — {name}')
  const [taskDescription, setTaskDescription] = useState(targetType === 'course'
    ? 'Откройте приложение РТМ Обучение. Во вкладке «Обучение» выберите «Курсы», найдите «{course}» и пройдите его до {due_date}.'
    : targetType === 'article_revision'
      ? 'Откройте приложение РТМ Обучение. Во вкладке «Обучение» выберите «Обновления», найдите «{course}» и ознакомьтесь до {due_date}.'
      : 'Откройте приложение РТМ Обучение. Во вкладке «Обучение» выберите «Курсы», найдите «{course}» и пройдите материал до {due_date}.')
  const [draft, setDraft] = useState<Campaign | null>(initialCampaign ?? null)
  const [draftLoaded, setDraftLoaded] = useState(initialCampaign?.status !== 'draft')
  const [preview, setPreview] = useState<CampaignPreview | null>(null)
  const [assignments, setAssignments] = useState<Assignment[] | null>(null)
  const [selectedAssignment, setSelectedAssignment] = useState<string | null>(null)
  const [selectedReview, setSelectedReview] = useState<string | null>(null)
  const [delivery, setDelivery] = useState<Delivery | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [addReason, setAddReason] = useState('')
  const [addError, setAddError] = useState('')
  const [addNotice, setAddNotice] = useState('')

  useEffect(() => {
    if (initialCampaign?.status !== 'draft') return
    let active = true
    request<SavedDraft>(`/admin/campaigns/${initialCampaign.id}/draft`)
      .then(saved => {
        if (!active) return
        setDraft(saved); setSelected(saved.status === 'active' ? [] : saved.selected_people); setReviewers(saved.reviewer_people)
        setSelectedDepartments(saved.department_ids); setIncludeSubdepartments(saved.include_subdepartments)
        setIncludeNewEmployees(Boolean(saved.include_new_employees)); setNotify(saved.notify_enabled); setTask(saved.task_enabled)
        setTaskTitle(saved.task_title); setTaskDescription(saved.task_description)
        if (saved.due_at) {
          const date = new Date(saved.due_at)
          const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
          setAbsolute(local)
        }
        setDraftLoaded(true)
      }).catch(cause => { if (active) setError((cause as Error).message) })
    return () => { active = false }
  }, [initialCampaign?.id, initialCampaign?.status])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      request<Person[]>(`/admin/employees/recipients?search=${encodeURIComponent(search)}`)
        .then(rows => { if (active) setPeople(rows) })
        .catch(e => { if (active) setError((e as Error).message) })
    }, 200)
    return () => { active = false; clearTimeout(timer) }
  }, [search])

  useEffect(() => {
    request<Department[]>('/admin/employees/departments').then(setDepartments).catch(e => setError((e as Error).message))
  }, [])

  useEffect(() => {
    if (!draft || draft.status !== 'draft') return
    let active = true
    request<CampaignPreview>(`/admin/campaigns/${draft.id}/preview`)
      .then(value => { if (active) setPreview(value) })
      .catch(e => { if (active) setError((e as Error).message) })
    return () => { active = false }
  }, [draft])

  function toggle(person: Person, list: Person[], setter: (next: Person[]) => void) {
    setter(list.some(row => row.bitrix_id === person.bitrix_id)
      ? list.filter(row => row.bitrix_id !== person.bitrix_id) : [...list, person])
  }

  async function saveDraft() {
    if (!selected.length && !selectedDepartments.length) { setError('Выберите сотрудников или подразделение.'); return }
    if (!absolute) { setError('Укажите дату и время окончания.'); return }
    setBusy(true); setError('')
    try {
      const saved = await request<Campaign>('/admin/campaigns', { method: 'POST', body: JSON.stringify({
        target_type: targetType, target_id: targetId, title: targetTitle,
        recipient_bitrix_ids: selected.map(row => row.bitrix_id), reviewer_bitrix_ids: reviewers.map(row => row.bitrix_id),
        department_ids: selectedDepartments, include_subdepartments: includeSubdepartments,
        include_new_employees: selectedDepartments.length > 0 && includeNewEmployees,
        due_mode: 'absolute', due_days: null,
        due_at: new Date(absolute).toISOString(),
        notify_enabled: notify, task_enabled: task, task_title: task ? taskTitle : '', task_description: task ? taskDescription : '',
      }) })
      setDraft(saved)
      await launch(saved)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function launch(campaign: Campaign | null = draft) {
    if (!campaign || !await appConfirm(`Запустить обучение для ${campaign.recipient_count} сотрудников?`)) return
    setBusy(true); setError('')
    try {
      const launched = await request<Campaign>(`/admin/campaigns/${campaign.id}/launch`, { method: 'POST', body: JSON.stringify({ confirmed: true }) })
      setDraft(launched)
      setDelivery(await request<Delivery>(`/admin/campaigns/${launched.id}/delivery`))
    }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function loadAssignments() {
    if (!draft) return
    setBusy(true); setError('')
    try { setAssignments(await request<Assignment[]>(`/admin/campaigns/${draft.id}/assignments`)) }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function restoreRecipient(row: Assignment) {
    const reason = (await appPrompt(`Почему возвращаем ${row.employee_name} к изучению?`))?.trim()
    if (!reason) return
    if (reason.length < 10) { setError('Укажите причину не короче 10 символов.'); return }
    if (!await appConfirm(`Вернуть ${row.employee_name} к изучению? История сохранится.`)) return
    setBusy(true); setError('')
    try { await request(`/admin/assignments/${row.id}/restore`, { method: 'POST', body: JSON.stringify({ reason, confirmed: true }) }); await loadAssignments() }
    catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  async function exemptRecipient(row: Assignment) {
    const reason = (await appPrompt(`Почему освобождаем ${row.employee_name} от прохождения?`))?.trim()
    if (!reason) return
    if (reason.length < 10) { setError('Укажите причину не короче 10 символов.'); return }
    if (!await appConfirm(`Освободить ${row.employee_name}? История прохождения сохранится.`)) return
    setBusy(true); setError('')
    try { await request(`/admin/assignments/${row.id}/exempt`, { method: 'POST', body: JSON.stringify({ reason, confirmed: true }) }); await loadAssignments() }
    catch (cause) { setError((cause as Error).message) }
    finally { setBusy(false) }
  }

  async function addRecipients() {
    if (!draft || !selected.length) return
    const reason = addReason.trim()
    if (reason.length < 10) { setAddError('Напишите причину добавления: не менее 10 символов.'); return }
    if (!await appConfirm(`Добавить ${selected.length} сотрудников? Уже назначенные повторно добавлены не будут.`)) return
    setBusy(true); setError(''); setAddError(''); setAddNotice('')
    try {
      const result = await request<{ added_ids: number[]; already_assigned_ids: number[]; recipient_count: number }>(
        `/admin/campaigns/${draft.id}/recipients`, { method: 'POST', body: JSON.stringify({
          recipient_bitrix_ids: selected.map(row => row.bitrix_id), reason, confirmed: true,
        }) })
      setDraft({ ...draft, recipient_count: result.recipient_count })
      setSelected([])
      setAddReason('')
      setAddNotice(result.added_ids.length ? `Добавлено сотрудников: ${result.added_ids.length}. Они уже появились в списке назначений.` : 'Все выбранные сотрудники уже были назначены.')
      setAssignments(await request<Assignment[]>(`/admin/campaigns/${draft.id}/assignments`))
      setDelivery(await request<Delivery>(`/admin/campaigns/${draft.id}/delivery`))
    } catch (e) { setAddError((e as Error).message) } finally { setBusy(false) }
  }

  async function changeNewEmployees() {
    if (!draft) return
    const enabled = !draft.include_new_employees
    const reason = (await appPrompt(enabled
      ? 'Причина включения автоматических назначений новым сотрудникам'
      : 'Причина отключения автоматических назначений'))?.trim()
    if (!reason) return
    if (reason.length < 10) { setError('Причина должна быть не короче 10 символов.'); return }
    if (!await appConfirm(`${enabled ? 'Включить' : 'Отключить'} назначения новым сотрудникам выбранных подразделений?`)) return
    setBusy(true); setError('')
    try {
      const updated = await request<Campaign>(`/admin/campaigns/${draft.id}/new-employees`, {
        method: 'PUT', body: JSON.stringify({ enabled, reason, confirmed: true }),
      })
      setDraft(updated)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  async function retryJob(id: string) {
    const reason = (await appPrompt('Причина повторной доставки'))?.trim()
    if (!reason) return
    if (reason.length < 10) { setError('Причина должна быть не короче 10 символов.'); return }
    if (!await appConfirm('Повторить доставку после устранения причины ошибки?')) return
    setBusy(true); setError('')
    try {
      await request(`/admin/outbox/${id}/retry`, { method: 'POST', body: JSON.stringify({ reason, confirmed: true }) })
      if (draft) setDelivery(await request<Delivery>(`/admin/campaigns/${draft.id}/delivery`))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return <>
    <BackButton label="Назад" onClick={onBack} />
    <div className="heading"><div><h1>{targetType === 'course' ? 'Назначить обучение' : targetType === 'article_revision' ? 'Назначить обновление' : 'Назначить материал'}</h1><p>{targetTitle}</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    {draft?.status === 'draft' && !draftLoaded ? <div className="panel" role="status">Загружаем сохранённый черновик…</div> : draft?.status === 'active' ? <div className="panel campaign-active-summary">
      <div className="campaign-active-heading"><span className="campaign-active-icon">✓</span><div><h2>Кампания запущена</h2><p>Назначений: {draft.recipient_count}. Доставка уведомлений и задач обрабатывается отдельно.</p></div></div>
      <div className="course-actions"><button type="button" disabled={busy} aria-expanded={assignments !== null} onClick={() => assignments ? setAssignments(null) : void loadAssignments()}>{assignments ? 'Скрыть назначения' : 'Показать назначения'}</button></div>
      {delivery && delivery.jobs.some(job => job.status === 'failed' || job.status === 'uncertain') && <details className="delivery-status"><summary>Есть ошибки доставки</summary><div className="table"><table><thead><tr><th>Сотрудник</th><th>Тип</th><th>Статус</th><th>Попытки</th><th>Действие</th></tr></thead><tbody>{delivery.jobs.map(job => <tr key={job.id}><td>{job.employee_name}</td><td>{job.kind === 'bitrix_task' ? 'Задача' : 'Уведомление'}</td><td>{job.status}{job.last_error ? ` · ${job.last_error}` : ''}</td><td>{job.attempts}</td><td>{job.status === 'failed' && <button disabled={busy} onClick={() => retryJob(job.id)}>Повторить</button>}</td></tr>)}</tbody></table></div></details>}
      {assignments && <div className="table campaign-assignment-table"><table><thead><tr><th>Сотрудник</th><th>Статус</th><th>Срок</th><th>Действия</th></tr></thead><tbody>{assignments.map(row => <tr key={row.id}><td><span className="campaign-assignee"><PersonAvatar person={{ bitrix_id: row.employee_bitrix_id, name: row.employee_name, can_review: false, photo_url: row.photo_url }} />{row.employee_name}</span></td><td>{assignmentStatus[row.status] || row.status}{row.is_overdue ? ' · Просрочено' : ''}</td><td>{row.due_at ? new Date(row.due_at).toLocaleString('ru-RU') : 'Без срока'}</td><td><span className="campaign-assignment-actions"><button type="button" onClick={() => setSelectedAssignment(row.id)}>Карточка</button>{row.status === 'exempted' ? <button type="button" disabled={busy} onClick={() => void restoreRecipient(row)}>Вернуть к изучению</button> : !['completed', 'cancelled'].includes(row.status) && <button type="button" disabled={busy} onClick={() => void exemptRecipient(row)}>Освободить</button>}</span></td></tr>)}</tbody></table></div>}
    </div> : <div className="campaign-form campaign-design">
      {draft?.status === 'draft' && <div className="campaign-draft-inline" role="status"><strong>Черновик сохранён</strong><span>Настройки ниже сохранены в кампании. При запуске будут использованы именно они.</span>{preview && <details><summary>Показать получателей и задачи ({preview.recipient_count})</summary><RecipientPreview preview={preview} />{preview.task_title && <p>Задача: {preview.task_title}</p>}</details>}</div>}
      <fieldset className="campaign-saved-fields" disabled={draft?.status === 'draft'}>
      <section className="panel campaign-recipients"><div className="campaign-card-head"><h2>Получатели</h2><span className="campaign-count">Выбраны сотрудники: {selected.length}</span></div><p>Сотрудники и подразделения объединяются без дублей. Итоговое количество покажем после сохранения черновика.</p><label>Подразделения<GlassSelect aria-label="Подразделения" value="" onChange={e => { const id = Number(e.target.value); if (id && !selectedDepartments.includes(id)) setSelectedDepartments(current => [...current, id]) }}><option value="">Выберите подразделение</option>{departments.map(department => <option key={department.id} value={department.id}>{department.title}</option>)}</GlassSelect></label><div className="campaign-chip-list">{selectedDepartments.map(id => <button key={id} className="department-chip" onClick={() => setSelectedDepartments(current => current.filter(value => value !== id))}>{departments.find(row => row.id === id)?.title || id} <X size={14} aria-hidden="true" /></button>)}</div>{selectedDepartments.length > 0 && <div className="campaign-department-options"><label><input type="checkbox" checked={includeSubdepartments} onChange={e => setIncludeSubdepartments(e.target.checked)} /> Включить подотделы</label><label><input type="checkbox" checked={includeNewEmployees} onChange={e => setIncludeNewEmployees(e.target.checked)} /> Назначать новым сотрудникам после запуска</label><p>Новыми считаются сотрудники, впервые появившиеся в синхронизации Bitrix24 после включения правила.</p></div>}<div className="campaign-search"><Search size={18} aria-hidden="true" /><input aria-label="Найти сотрудника" placeholder="Поиск по сотрудникам" value={search} onChange={e => setSearch(e.target.value)} /></div><div className="campaign-people">{people.map(person => <label key={person.bitrix_id}><input type="checkbox" checked={selected.some(row => row.bitrix_id === person.bitrix_id)} onChange={() => toggle(person, selected, setSelected)} /><PersonAvatar person={person} /><span>{person.name}</span>{selected.some(row => row.bitrix_id === person.bitrix_id) && <Check size={17} aria-hidden="true" />}</label>)}</div>{selected.length > 0 && <div className="campaign-chip-list">{selected.map(person => <button type="button" className="campaign-person-chip" key={person.bitrix_id} onClick={() => toggle(person, selected, setSelected)}><PersonAvatar person={person} />{person.name}<X size={14} aria-hidden="true" /></button>)}</div>}</section>
      <section className="panel campaign-reviewers"><h2>Ответственные за проверку</h2><p>Выберите преподавателей для маршрутизации ответов.</p><div className="campaign-people">{people.filter(person => person.can_review).map(person => <label key={person.bitrix_id}><input type="checkbox" checked={reviewers.some(row => row.bitrix_id === person.bitrix_id)} onChange={() => toggle(person, reviewers, setReviewers)} /><PersonAvatar person={person} /><span>{person.name}</span>{reviewers.some(row => row.bitrix_id === person.bitrix_id) && <Check size={17} aria-hidden="true" />}</label>)}</div></section>
      <section className="panel campaign-due"><h2>Срок</h2><div className="campaign-date-label">Дата и время окончания<DateTimeField label="Дата и время окончания" value={absolute} onChange={setAbsolute} withTime /></div></section>
      <section className="panel campaign-delivery"><h2>Уведомления и задачи</h2><label className="campaign-toggle"><Bell size={19} aria-hidden="true" /><span>Отправить уведомление Bitrix24</span><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} /><span className="campaign-toggle-switch" aria-hidden="true" /></label><label className="campaign-toggle"><Check size={19} aria-hidden="true" /><span>Создать задачу Bitrix24</span><input type="checkbox" checked={task} onChange={e => setTask(e.target.checked)} /><span className="campaign-toggle-switch" aria-hidden="true" /></label></section>
      {task && <section className="panel campaign-task"><h2>Настройка задачи Bitrix24</h2><label>Название задачи<input value={taskTitle} onChange={e => setTaskTitle(e.target.value)} /></label><label>Описание задачи<textarea value={taskDescription} onChange={e => setTaskDescription(e.target.value)} /></label><p>Поля {'{course}'}, {'{name}'}, {'{link}'}, {'{due_date}'} будут автоматически подставлены для каждого получателя.</p></section>}
      </fieldset>
      <div className="campaign-footer"><p>Сотрудников: {selected.length} · подразделений: {selectedDepartments.length}</p><button className="primary" disabled={busy || (!selected.length && !selectedDepartments.length)} onClick={() => { if (draft?.status === 'draft') void launch(); else void saveDraft() }}>{draft?.status === 'draft' ? 'Запустить сохранённую кампанию' : 'Сохранить и запустить'}</button></div>
    </div>}
    {draft?.status === 'active' && <section className="panel campaign-active-people"><h2>Добавить сотрудников</h2><p>Выберите сотрудников и укажите причину добавления. Новые назначения сразу появятся в списке выше.</p><div className="campaign-search"><Search size={18} aria-hidden="true" /><input aria-label="Найти сотрудника для кампании" placeholder="Поиск по имени или ID Битрикс24" value={search} onChange={e => setSearch(e.target.value)} /></div><div className="campaign-people">{people.map(person => <label key={person.bitrix_id}><input type="checkbox" checked={selected.some(row => row.bitrix_id === person.bitrix_id)} onChange={() => toggle(person, selected, setSelected)} /><PersonAvatar person={person} /><span>{person.name}<small>#{person.bitrix_id}</small></span>{selected.some(row => row.bitrix_id === person.bitrix_id) && <Check size={17} aria-hidden="true" />}</label>)}</div>{selected.length > 0 && <div className="campaign-chip-list">{selected.map(person => <button type="button" className="campaign-person-chip" key={person.bitrix_id} onClick={() => toggle(person, selected, setSelected)}><PersonAvatar person={person} /><span>{person.name}</span><X size={14} aria-hidden="true" /></button>)}</div>}<label className="campaign-add-reason">Причина добавления<input value={addReason} maxLength={1000} aria-invalid={Boolean(addError)} placeholder="Например: сотрудник присоединился к команде" onChange={event => { setAddReason(event.target.value); setAddError('') }} /></label>{addError && <p className="error" role="alert">{addError}</p>}{addNotice && <p className="campaign-add-notice" role="status">{addNotice}</p>}<button className="primary" disabled={busy || selected.length === 0} onClick={addRecipients}>{busy ? 'Добавляем…' : `Добавить выбранных (${selected.length})`}</button></section>}
    {draft?.status === 'active' && draft.has_department_rule && <section className="panel"><h2>Новые сотрудники</h2><p>Сейчас автоматическое назначение {draft.include_new_employees ? 'включено' : 'выключено'}. При следующей синхронизации Битрикс24 новое назначение получит сотрудник, впервые замеченный после включения правила и попавший в выбранное подразделение.</p><button disabled={busy} onClick={changeNewEmployees}>{draft.include_new_employees ? 'Отключить' : 'Включить'} назначения новым сотрудникам</button></section>}
    {selectedAssignment && <div className="review-card-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedAssignment(null) }}><section className="review-card-dialog" role="dialog" aria-modal="true" aria-label="Карточка сотрудника"><ReviewAssignment id={selectedAssignment} onBack={() => { setSelectedAssignment(null); void loadAssignments() }} onOpenReview={setSelectedReview} /></section></div>}
    {selectedReview && <div className="review-card-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelectedReview(null) }}><section className="review-card-dialog" role="dialog" aria-modal="true" aria-label="Проверка ответа"><ReviewPanel initialReviewId={selectedReview} onClose={() => setSelectedReview(null)} /></section></div>}
  </>
}
