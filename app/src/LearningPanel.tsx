import BackButton from './BackButton'
import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArticleView, type Article } from './KnowledgePanel'
import TestAttemptPanel from './TestAttemptPanel'
import LearnerLoading from './LearnerLoading'
import { CircleCheckBig, ClipboardCheck, FileText, RefreshCw } from 'lucide-react'

type Assignment = { id: string; title: string; target_type: string; status: string; due_at: string | null; is_overdue: boolean }
type LearningItem = { id: string; kind: string; title: string; required: boolean; completed: boolean; locked: boolean; test_id: string | null; article: { id: string; summary: string; body: Record<string, unknown>; requires_watch?: boolean } | null }
type CourseDetail = { id: string; title: string; status: string; target_type: 'course'; due_at: string | null; required_total: number; required_done: number; progress_total: number; progress_done: number; course: { title: string; description: string; mode: string; sections: { id: string; title: string; items: LearningItem[] }[] } }
type RevisionDetail = { id: string; title: string; status: string; target_type: 'article_revision'; due_at: string | null; revision: { id: string; article_title: string; number: number; date: string; description: string; body: Record<string, unknown>; acknowledged: boolean; test_id: string | null } }
type StandaloneArticleDetail = { id: string; title: string; status: string; target_type: 'course_article'; due_at: string | null; article: { id: string; title: string; summary: string; body: Record<string, unknown> } }
type StandaloneTestDetail = { id: string; title: string; status: string; target_type: 'course_test'; due_at: string | null; test: { id: string; title: string } }
type Detail = CourseDetail | RevisionDetail | StandaloneArticleDetail | StandaloneTestDetail
const api = '/education-next/api'
const statusNames: Record<string, string> = { not_started: 'Не приступил', in_progress: 'В процессе', pending_review: 'Ожидает проверки', returned: 'Возвращено', completed: 'Завершено', exempted: 'Освобождён', cancelled: 'Отменено' }
const overdue = (value: { status: string; due_at: string | null }) => value.status !== 'completed' && !!value.due_at && new Date(value.due_at).getTime() < Date.now()

function CompletionNote({ children }: { children: string }) {
  return <p className="learning-completion-note" role="status"><CircleCheckBig size={19} aria-hidden="true" /><span>{children}</span></p>
}

function CompletedTest({ title, hideTitle = false }: { title: string; hideTitle?: boolean }) {
  return <section className="learning-completed-test" role="status"><span className="learning-completed-icon" aria-hidden="true"><CircleCheckBig size={30} /></span><div><span className="learning-completed-eyebrow">Результат сохранён</span><h2>Тест завершён</h2>{!hideTitle && <p>{title}</p>}<p>Этот тест уже пройден. Его результат учтён в вашем обучении.</p></div></section>
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options })
  if (!response.ok) throw new Error(response.status === 409 ? 'Действие сейчас недоступно. Обновите назначение.' : `Не удалось загрузить обучение (${response.status}).`)
  return response.json() as Promise<T>
}

export default function LearningPanel({ tab, onTabChange }: { tab: 'courses' | 'updates'; onTabChange: (tab: 'courses' | 'updates') => void }) {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [detail, setDetail] = useState<Detail | null>(null)
  const [itemId, setItemId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [pullDistance, setPullDistance] = useState(0)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const pullStart = useRef<number | null>(null)
  const selectedItem = detail?.target_type === 'course' ? detail.course.sections.flatMap(section => section.items).find(item => item.id === itemId) : null
  const insideCourseItem = detail?.target_type === 'course' && !!selectedItem
  const readingArticle = (insideCourseItem && !!selectedItem?.article) || (detail?.target_type === 'course_article' && detail.status !== 'not_started')

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [detail?.id, itemId])

  useEffect(() => {
    let active = true
    request<Assignment[]>('/my/assignments').then(rows => { if (active) setAssignments(rows) })
      .catch(e => { if (active) setError((e as Error).message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function open(id: string) {
    const fromList = !detail
    setError('')
    if (fromList) setOpeningId(id)
    try {
      const next = await request<Detail>(`/my/assignments/${id}`)
      const update = () => { setDetail(next); setItemId(null) }
      if (fromList && window.matchMedia('(max-width: 760px) and (prefers-reduced-motion: no-preference)').matches && document.startViewTransition) {
        const transition = document.startViewTransition(() => flushSync(update))
        void transition.finished.finally(() => setOpeningId(null))
      } else { update(); setOpeningId(null) }
    } catch (e) { setError((e as Error).message); setOpeningId(null) }
    finally { setLoading(false) }
  }

  async function refreshAssignments() {
    if (refreshing) return
    setRefreshing(true); setError('')
    try { setAssignments(await request<Assignment[]>('/my/assignments')) }
    catch (cause) { setError((cause as Error).message) }
    finally { setRefreshing(false); setPullDistance(0) }
  }

  function pullStartAt(event: TouchEvent) {
    pullStart.current = event.touches.length === 1 && window.scrollY <= 1 && !loading && !refreshing ? event.touches[0].clientY : null
  }
  function pullMoveTo(event: TouchEvent) {
    if (pullStart.current === null || event.touches.length !== 1) return
    const distance = event.touches[0].clientY - pullStart.current
    setPullDistance(distance > 0 && window.scrollY <= 1 ? Math.min(92, distance * .48) : 0)
  }
  function pullEnd() {
    pullStart.current = null
    if (pullDistance >= 52) void refreshAssignments()
    else setPullDistance(0)
  }

  async function action(path: string) {
    if (!detail) return
    setBusy(true); setError('')
    try { await request(path, { method: 'POST' }); await open(detail.id) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }

  async function openCourseItem(item: LearningItem) {
    if (detail?.target_type === 'course' && detail.status === 'not_started') {
      setBusy(true); setError('')
      try {
        await request(`/my/assignments/${detail.id}/start`, { method: 'POST' })
        const fresh = await request<Detail>(`/my/assignments/${detail.id}`)
        if (fresh.target_type === 'course' && fresh.required_total === 0 && item.kind === 'article' && !item.completed && !item.article?.requires_watch) {
          await request(`/my/assignments/${detail.id}/items/${item.id}/view`, { method: 'POST' })
          setDetail(await request<Detail>(`/my/assignments/${detail.id}`))
        } else setDetail(fresh)
        setItemId(item.id)
      } catch (cause) { setError((cause as Error).message) } finally { setBusy(false) }
      return
    }
    setItemId(item.id)
    if (!detail || detail.target_type !== 'course' || detail.status !== 'in_progress' ||
        detail.required_total !== 0 || item.kind !== 'article' || item.completed) return
    if (item.article?.requires_watch) return
    try {
      await request(`/my/assignments/${detail.id}/items/${item.id}/view`, { method: 'POST' })
      setDetail(await request<Detail>(`/my/assignments/${detail.id}`))
    } catch (cause) { setError((cause as Error).message) }
  }

  const filtered = assignments.filter(row => tab === 'courses'
    ? ['course', 'course_article', 'course_test'].includes(row.target_type)
    : row.target_type === 'article_revision')
  return <>
    {detail && <div className="learning-topline"><BackButton label={insideCourseItem ? 'К программе' : 'К обучению'} onClick={() => { if (insideCourseItem) { setItemId(null); return } setDetail(null); setItemId(null); request<Assignment[]>('/my/assignments').then(setAssignments).catch(e => setError((e as Error).message)) }} /><div className="learning-revision-state" aria-label="Состояние назначения"><span className="learning-status" data-status={overdue(detail) ? 'overdue' : detail.status}>{detail.status === 'completed' ? 'Завершено' : overdue(detail) ? 'Просрочено' : detail.due_at ? new Date(detail.due_at).toLocaleDateString('ru-RU') : (statusNames[detail.status] ?? detail.status)}</span></div></div>}
    {!readingArticle && <div className={detail ? 'learning-detail-header' : ''} style={detail && openingId ? { viewTransitionName: 'learner-open-card' } : undefined}><div className={`heading ${detail ? 'learning-detail-heading' : ''}`}><div><h1>{detail ? selectedItem?.test_id ? selectedItem.title : detail.title : 'Обучение'}</h1>{!detail && <p>Ваши назначенные курсы и обновления.</p>}</div></div></div>}
    {error && <div className="error" role="alert">{error}</div>}
    {detail ? <>
      {!readingArticle && detail.status === 'not_started' && <div className="learning-detail-actions"><button className="primary" disabled={busy} onClick={() => action(`/my/assignments/${detail.id}/start`)}>Начать обучение</button></div>}
      {detail.target_type === 'course' && <>
        {!insideCourseItem && detail.required_total === 0 && detail.progress_total > 0 && detail.progress_done === detail.progress_total && detail.status === 'in_progress' &&
          <button className="primary" disabled={busy} onClick={() => action(`/my/assignments/${detail.id}/complete`)}>Завершить курс</button>}
        {selectedItem?.article ? <><ArticleView key={selectedItem.id} article={{ id: selectedItem.article.id, title: selectedItem.title, summary: selectedItem.article.summary, body: selectedItem.article.body, row_version: 1 } as Article} editable={false} assignmentId={detail.status === 'in_progress' ? detail.id : undefined} onSave={async () => {}} />{!selectedItem.completed && detail.status === 'in_progress' && <button className={`primary acknowledge-action ${busy ? 'is-completing' : ''}`} disabled={busy} onClick={() => action(`/my/assignments/${detail.id}/items/${selectedItem.id}/acknowledge`)}>Ознакомился</button>}{selectedItem.completed && <CompletionNote>Материал завершён</CompletionNote>}</> : selectedItem?.test_id ? <>{selectedItem.completed ? <CompletedTest title={selectedItem.title} hideTitle /> : <TestAttemptPanel key={selectedItem.id} assignmentId={detail.id} itemId={selectedItem.id} title={selectedItem.title} hideTitle />}</> : <div className="learning-sections">{detail.course.sections.map(section => <section className="panel" key={section.id}><h2>{section.title}</h2>{section.items.map(item => <button className="learning-item" key={item.id} disabled={item.locked || (!item.article && !item.test_id)} onClick={() => void openCourseItem(item)}><span className={`learning-item-icon ${item.kind === 'article' ? 'is-article' : 'is-test'}`} aria-hidden="true">{item.kind === 'article' ? <FileText size={19} /> : <ClipboardCheck size={19} />}</span><span className="learning-item-body"><b>{item.title}</b><small>{item.completed ? 'Завершено' : item.locked ? 'Пока недоступно' : item.required ? 'Обязательно' : 'Необязательно'}</small></span></button>)}{section.items.length === 0 && <p>В разделе пока нет материалов.</p>}</section>)}</div>}
      </>}
      {detail.target_type === 'article_revision' && detail.status !== 'not_started' && <div className="learning-revision">{detail.revision.description && <p className="learning-revision-description">{detail.revision.description}</p>}<ArticleView key={detail.revision.id} article={{ id: detail.revision.id, title: detail.revision.article_title, summary: '', body: detail.revision.body, row_version: 1 } as Article} editable={false} hideTitle assignmentId={detail.status === 'in_progress' ? detail.id : undefined} onSave={async () => {}} />{!detail.revision.acknowledged && detail.status === 'in_progress' && <button className={`primary acknowledge-action ${busy ? 'is-completing' : ''}`} disabled={busy} onClick={() => action(`/my/assignments/${detail.id}/revision/acknowledge`)}>Ознакомился</button>}{detail.revision.acknowledged && (detail.revision.test_id ? detail.status === 'completed' ? <CompletionNote>Обновление и тест завершены</CompletionNote> : <TestAttemptPanel key={detail.revision.test_id} assignmentId={detail.id} title={`Тест редакции № ${detail.revision.number}`} /> : <CompletionNote>Обновление подтверждено</CompletionNote>)}</div>}
      {detail.target_type === 'course_article' && detail.status !== 'not_started' && <div className="learning-revision"><ArticleView key={detail.article.id} article={{ id: detail.article.id, title: detail.article.title, summary: detail.article.summary, body: detail.article.body, row_version: 1 } as Article} editable={false} assignmentId={detail.status === 'in_progress' ? detail.id : undefined} onSave={async () => {}} />{detail.status === 'in_progress' && <button className={`primary acknowledge-action ${busy ? 'is-completing' : ''}`} disabled={busy} onClick={() => action(`/my/assignments/${detail.id}/article/acknowledge`)}>Ознакомился</button>}{detail.status === 'completed' && <CompletionNote>Статья завершена</CompletionNote>}</div>}
      {detail.target_type === 'course_test' && <div className="learning-revision">{detail.status === 'completed' ? <CompletedTest title={detail.test.title} /> : detail.status === 'not_started' ? <p>Начните обучение, чтобы открыть тест.</p> : <TestAttemptPanel key={detail.test.id} assignmentId={detail.id} standaloneTest title={detail.test.title} hideTitle />}</div>}
    </> : <><div className="tabs" data-current-tab={tab}><button className={tab === 'courses' ? 'active' : ''} onClick={() => onTabChange('courses')}>Курсы</button><button className={tab === 'updates' ? 'active' : ''} onClick={() => onTabChange('updates')}>Обновления</button></div>{loading ? <LearnerLoading label="Загружаем назначения" /> : <><div className="table learning-desktop-list" key={`desktop-${tab}`}><table><thead><tr><th>Название</th><th>Статус</th><th>Срок</th></tr></thead><tbody>{filtered.map(row => <tr key={row.id} tabIndex={0} onClick={() => open(row.id)} onKeyDown={e => e.key === 'Enter' && open(row.id)}><td><b>{row.title}</b></td><td><span className="assignment-status-pill" data-status={row.is_overdue && row.status !== 'completed' ? 'overdue' : row.status}>{row.is_overdue && row.status !== 'completed' ? 'Просрочено' : statusNames[row.status] ?? row.status}</span></td><td>{row.due_at ? new Date(row.due_at).toLocaleDateString('ru-RU') : 'Без срока'}{row.is_overdue && <strong> · Просрочено</strong>}</td></tr>)}</tbody></table></div><div className="learning-pull-region" onTouchStart={pullStartAt} onTouchMove={pullMoveTo} onTouchEnd={pullEnd} onTouchCancel={pullEnd}><div className="learning-pull-indicator" role="status" aria-live="polite" style={{ height: refreshing ? 42 : pullDistance }}>{(refreshing || pullDistance > 8) && <RefreshCw size={15} className={refreshing ? 'is-refreshing' : ''} aria-hidden="true" />}{refreshing ? 'Обновляем назначения…' : pullDistance >= 52 ? 'Отпустите, чтобы обновить' : pullDistance > 8 ? 'Потяните для обновления' : ''}</div><div className="learning-mobile-list" key={`mobile-${tab}`} aria-label={tab === 'courses' ? 'Назначенные курсы' : 'Назначенные обновления'}>{filtered.map(row => <button type="button" className={`learning-mobile-card ${openingId === row.id ? 'is-opening' : ''}`} style={openingId === row.id ? { viewTransitionName: 'learner-open-card' } : undefined} aria-busy={openingId === row.id} data-status={row.is_overdue && row.status !== 'completed' ? 'overdue' : row.status} key={row.id} onClick={() => open(row.id)}><strong>{row.title}</strong><span className="learning-mobile-meta"><span className="learning-mobile-status">{row.is_overdue && row.status !== 'completed' ? 'Просрочено' : statusNames[row.status] ?? row.status}</span><span>{row.due_at ? `Срок: ${new Date(row.due_at).toLocaleDateString('ru-RU')}` : 'Без срока'}</span></span></button>)}</div></div>{filtered.length === 0 && <div className="empty">{tab === 'courses' ? 'Назначенных курсов пока нет.' : 'Назначенных обновлений пока нет.'}</div>}</>}</>}
  </>
}
