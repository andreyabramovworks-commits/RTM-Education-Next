import BackButton from './BackButton'
import { useEffect, useState } from 'react'
import { FilePlus2, Layers3, Eye, FileText, Users, Trash2, X, Info } from 'lucide-react'
import CampaignWizard, { type Campaign } from './CampaignWizard'
import TestEditor from './TestEditor'
import DateTimeField from './DateTimeField'
import { appConfirm, appPrompt } from './AppDialog'
import { ArticleView, type Article as KnowledgeArticle } from './KnowledgePanel'

type Article = { id: string; title: string; summary: string; row_version: number }
type Revision = { id: string; number: number; title?: string; date: string; description: string; published_at: string; completion_mode: 'acknowledge' | 'full_test'; test_id: string | null; deleted_at?: string | null; delete_reason?: string | null }
type RevisionSnapshot = { id: string; article_id: string; number: number; date: string; description: string; body: Record<string, unknown> }
type TestSource = { id: string; title: string; source: 'course' | 'knowledge'; source_title: string }
type DraftTest = { id: string; title: string; updated_at: string }
const api = '/education-next/api'

function snapshotText(value: unknown): string {
  if (Array.isArray(value)) return value.map(snapshotText).join(' ')
  if (!value || typeof value !== 'object') return ''
  const node = value as Record<string, unknown>
  return [typeof node.text === 'string' ? node.text : '',
    node.attrs && typeof node.attrs === 'object' && typeof (node.attrs as Record<string, unknown>).snapshot === 'object'
      ? String(((node.attrs as Record<string, unknown>).snapshot as Record<string, unknown>)?.text ?? '') : '',
    snapshotText(node.content)].filter(Boolean).join(' ')
}

async function read<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options })
  if (!response.ok) {
    if (response.status === 409) {
      const detail = (await response.json() as { detail?: string }).detail
      throw new Error(detail === 'Google document snapshot is unavailable'
        ? 'Не удалось получить актуальный снимок Google Docs. Редакция не выпущена.'
        : 'Статья изменилась или редакция с этой датой уже есть. Обновите раздел.')
    }
    throw new Error(`Не удалось выполнить действие (${response.status}).`)
  }
  return response.json() as Promise<T>
}

export default function RevisionPanel({ article, canPublish, canWithdraw = false, initialRevisionId = '', onBack }: {
  article: Article; canPublish: boolean; canWithdraw?: boolean; initialRevisionId?: string; onBack: () => void
}) {
  const articleId = article.id
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [date, setDate] = useState('')
  const [revisionTitle, setRevisionTitle] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [completionMode, setCompletionMode] = useState<'acknowledge' | 'full_test'>('acknowledge')
  const [copyTestId, setCopyTestId] = useState('')
  const [testSources, setTestSources] = useState<TestSource[]>([])
  const [testSearch, setTestSearch] = useState('')
  const [sourceTab, setSourceTab] = useState<'new' | 'knowledge' | 'course'>('new')
  const [draftTests, setDraftTests] = useState<DraftTest[]>([])
  const [selectedDraftId, setSelectedDraftId] = useState('')
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [editingTestId, setEditingTestId] = useState<string | null>(null)
  const [viewingRevision, setViewingRevision] = useState<RevisionSnapshot | null>(null)
  const [revisionSearch, setRevisionSearch] = useState('')
  const [campaignRevisionId, setCampaignRevisionId] = useState<string | null>(null)
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!articleId) return
    read<Revision[]>(`/admin/knowledge/articles/${articleId}/revisions`).then(setRevisions).catch(e => setError((e as Error).message))
  }, [articleId])
  useEffect(() => {
    read<Campaign[]>('/admin/campaigns?target_type=article_revision')
      .then(setCampaigns).catch(e => setError((e as Error).message))
  }, [])
  useEffect(() => {
    if (!createOpen || !canPublish) return
    read<TestSource[]>('/admin/knowledge/test-sources').then(setTestSources).catch(e => setError((e as Error).message))
  }, [createOpen, canPublish])
  useEffect(() => {
    if (!createOpen || !canPublish) return
    read<DraftTest[]>(`/admin/knowledge/articles/${articleId}/draft-tests`).then(setDraftTests).catch(e => setError((e as Error).message))
  }, [createOpen, canPublish, articleId, editingTestId])

  async function createDraftTest() {
    setSaving(true); setError('')
    try {
      const draft = await read<DraftTest>(`/admin/knowledge/articles/${articleId}/draft-tests`, { method: 'POST' })
      setSelectedDraftId(draft.id); setDraftTests(rows => [draft, ...rows]); setEditingTestId(draft.id)
    } catch (cause) { setError((cause as Error).message) } finally { setSaving(false) }
  }
  useEffect(() => {
    if (!initialRevisionId) return
    read<RevisionSnapshot>(`/admin/knowledge/revisions/${initialRevisionId}`)
      .then(snapshot => {
        if (snapshot.article_id === articleId) setViewingRevision(snapshot)
        else setError('Редакция из ссылки принадлежит другой статье. Выберите её в истории.')
      })
      .catch(() => setError('Редакция из ссылки не найдена. Выберите её в истории статьи.'))
  }, [articleId, initialRevisionId])

  function closeCampaign() {
    setCampaignRevisionId(null); setSelectedCampaign(null)
    read<Campaign[]>('/admin/campaigns?target_type=article_revision')
      .then(setCampaigns).catch(e => setError((e as Error).message))
  }

  async function openRevision(id: string) {
    setError('')
    try { setViewingRevision(await read<RevisionSnapshot>(`/admin/knowledge/revisions/${id}`)); setRevisionSearch('') }
    catch (e) { setError((e as Error).message) }
  }

  async function publish() {
    if (!article || !date || !revisionTitle.trim() || !description.trim()) return
    setConfirmPublish(false)
    setSaving(true); setError('')
    try {
      const revision = await read<Revision>(`/admin/knowledge/articles/${article.id}/revisions`, {
        method: 'POST', body: JSON.stringify({ revision_date: date, title: revisionTitle.trim(), description: description.trim(),
          row_version: article.row_version, completion_mode: completionMode,
          copy_test_id: completionMode === 'full_test' && sourceTab !== 'new' && copyTestId ? copyTestId : null,
          draft_test_id: completionMode === 'full_test' && sourceTab === 'new' && selectedDraftId ? selectedDraftId : null }),
      })
      setRevisions(rows => [revision, ...rows]); setDescription(''); setRevisionTitle(''); setDate(''); setCreateOpen(false)
      if (revision.test_id) setEditingTestId(revision.test_id)
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  async function withdraw(revision: Revision) {
    if (!article || revision.deleted_at) return
    const reason = (await appPrompt(`Причина удаления редакции № ${revision.number}. Назначения и результаты сохранятся.`))?.trim()
    if (!reason) return
    if (!await appConfirm(`Удалить редакцию № ${revision.number} статьи «${article.title}»? Новые назначения станут недоступны.`)) return
    setSaving(true); setError('')
    try {
      const result = await read<{ deleted_at: string; delete_reason: string }>(`/admin/knowledge/articles/${article.id}/revisions/${revision.id}/withdraw`, {
        method: 'POST', body: JSON.stringify({ reason, confirmed: true }),
      })
      setRevisions(rows => rows.map(row => row.id === revision.id ? { ...row, ...result } : row))
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  const sourcePicker = <div className="revision-test-source">
    <div className="revision-source-tabs" role="tablist" aria-label="Источник теста">
      {([['new', 'Новый тест'], ['knowledge', 'База знаний'], ['course', 'Курсы']] as const).map(([kind, label]) =>
        <button type="button" role="tab" aria-selected={sourceTab === kind} key={kind} onClick={() => { setSourceTab(kind); setTestSearch('') }}>{label}</button>)}
    </div>
    {sourceTab === 'new' ? <div className="revision-drafts">
      <p>Создайте тест сейчас. До выпуска редакции он останется скрытым черновиком этой статьи.</p>
      <button type="button" className="revision-new-test" disabled={saving} onClick={() => void createDraftTest()}>+ Создать новый тест</button>
      {draftTests.map(draft => <div className="revision-draft-row" key={draft.id}>
        <button type="button" className={selectedDraftId === draft.id ? 'selected' : ''} onClick={() => setSelectedDraftId(draft.id)}>{draft.title} <small>Черновик</small></button>
        <button type="button" onClick={() => { setSelectedDraftId(draft.id); setEditingTestId(draft.id) }}>Редактировать</button>
      </div>)}
    </div> : <div className="revision-source-search">
      <label>{sourceTab === 'knowledge' ? 'Найти тест в Базе знаний' : 'Найти тест в курсах'}
        <input aria-label={sourceTab === 'knowledge' ? 'Поиск теста в Базе знаний' : 'Поиск теста в курсах'}
          placeholder={sourceTab === 'knowledge' ? 'Название статьи, редакции или теста' : 'Название курса или теста'}
          value={testSearch} onChange={event => setTestSearch(event.target.value)} /></label>
      <div className="revision-test-results" role="listbox" aria-label={sourceTab === 'knowledge' ? 'Тесты Базы знаний' : 'Тесты курсов'}>
        {testSources.filter(row => row.source === sourceTab && (row.title + row.source_title).toLocaleLowerCase('ru').includes(testSearch.toLocaleLowerCase('ru'))).map(row =>
          <button type="button" role="option" aria-selected={copyTestId === row.id} key={row.id} className={copyTestId === row.id ? 'selected' : ''} onClick={() => setCopyTestId(row.id)}><strong>{row.title}</strong><small>{row.source_title}</small></button>)}
        {!testSources.some(row => row.source === sourceTab && (row.title + row.source_title).toLocaleLowerCase('ru').includes(testSearch.toLocaleLowerCase('ru'))) && <p>Подходящих тестов нет.</p>}
      </div>
      <p>Выбранный тест будет скопирован в новую редакцию. Исходный тест сохранится отдельно.</p>
    </div>}
  </div>

  return <>
    {viewingRevision ? <div className="revision-history-view"><BackButton label="К редакциям" onClick={() => setViewingRevision(null)} /><div className="heading"><div><h1>{article.title} · редакция № {viewingRevision.number}</h1><p>{viewingRevision.description}</p></div></div><label>Поиск в сохранённой редакции<input value={revisionSearch} onChange={event => setRevisionSearch(event.target.value)} placeholder="Текст статьи или Google Docs" /></label>{revisionSearch.trim() && <p role="status">{snapshotText(viewingRevision.body).toLocaleLowerCase('ru-RU').includes(revisionSearch.trim().toLocaleLowerCase('ru-RU')) ? 'Найдено в редакции' : 'В редакции не найдено'}</p>}<ArticleView article={{ id: viewingRevision.article_id, title: article.title, summary: '', body: viewingRevision.body, row_version: 1 } as KnowledgeArticle} editable={false} onSave={async () => {}} /></div> : campaignRevisionId ? <CampaignWizard key={selectedCampaign?.id ?? campaignRevisionId} targetType="article_revision" targetId={campaignRevisionId} targetTitle={`${article.title} · редакция № ${revisions.find(row => row.id === campaignRevisionId)?.number ?? ''}`} initialCampaign={selectedCampaign} onBack={closeCampaign} /> : <>
    <BackButton label="К статье" onClick={onBack} />
    <div className="heading"><div><h1>Редакции статьи</h1></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    <section className="panel revision-history-panel"><div className="revision-history-head"><div className="revision-history-heading"><span className="revision-heading-icon"><Layers3 size={20} /></span><h2>История редакций</h2><span className="revision-count-pill">{revisions.length} {revisions.length === 1 ? 'редакция' : 'редакций'}</span></div>{canPublish && <button className="primary revision-create-button" type="button" onClick={() => { setError(''); setCreateOpen(true) }}><FilePlus2 size={17} />Создать редакцию</button>}</div>
      <div className="revision-history-list">{revisions.map(row => <div className="revision-card" key={row.id}><div className="revision-card-info"><div><strong>{row.title || `Редакция №${row.number}`} · {new Date(`${row.date}T00:00:00`).toLocaleDateString('ru-RU')}</strong><p>{row.description}</p>{row.deleted_at && <p>Удалена · {row.delete_reason}</p>}</div><div className="revision-card-method"><span>Тип подтверждения</span><b>{row.test_id ? 'Полный тест' : 'Ознакомление'}</b></div></div><div className="revision-card-actions"><button type="button" onClick={() => void openRevision(row.id)}><Eye size={16} />Просмотреть редакцию</button>{row.test_id && canPublish && <button type="button" onClick={() => setEditingTestId(row.test_id)}><FileText size={16} />Открыть тест</button>}{!row.deleted_at && <button type="button" onClick={() => { setCampaignRevisionId(row.id); setSelectedCampaign(null) }}><Users size={16} />Назначить обновление</button>}{campaigns.some(campaign => campaign.target_id === row.id) && <button type="button" onClick={() => { setCampaignRevisionId(row.id); setSelectedCampaign(campaigns.find(campaign => campaign.target_id === row.id && campaign.status === 'active') || campaigns.find(campaign => campaign.target_id === row.id) || null) }}><Users size={16} />Назначенные · {campaigns.filter(campaign => campaign.target_id === row.id).reduce((sum, campaign) => sum + campaign.recipient_count, 0)}</button>}{canWithdraw && !row.deleted_at && <button type="button" className="revision-delete" disabled={saving} onClick={() => void withdraw(row)}><Trash2 size={16} />Удалить редакцию</button>}{campaigns.filter(campaign => campaign.target_id === row.id).map(campaign => <button type="button" className="revision-campaign-chip" key={campaign.id} onClick={() => { setCampaignRevisionId(row.id); setSelectedCampaign(campaign) }}>Кампания: {campaign.status === 'active' ? 'активна' : 'черновик'} · {campaign.recipient_count}</button>)}</div></div>)}{revisions.length === 0 && <p className="revision-empty">Редакций пока нет.</p>}</div>
    </section>
    {createOpen && canPublish && <div className="revision-create-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setCreateOpen(false) }}><section className="revision-create-dialog" role="dialog" aria-modal="true" aria-label="Создание редакции"><button className="revision-create-close" type="button" aria-label="Закрыть" onClick={() => setCreateOpen(false)}><X size={19} /></button><div className="revision-create-main"><div className="revision-history-heading"><span className="revision-heading-icon"><FilePlus2 size={20} /></span><h2>Создание редакции</h2></div>{error && <p className="error" role="alert">{error}</p>}<div className="revision-form"><div className="revision-form-first-row"><label>Название редакции *<input aria-label="Название редакции" maxLength={240} placeholder="Введите название редакции" value={revisionTitle} onChange={event => setRevisionTitle(event.target.value)} /></label><label>Дата редакции *<DateTimeField label="Дата редакции" value={date} onChange={setDate} /></label></div><label className="revision-description-field">Что изменилось<textarea placeholder="Опишите изменения в этой редакции" value={description} onChange={event => setDescription(event.target.value)} /></label><fieldset className="revision-mode-options"><legend>Способ подтверждения</legend><label className="revision-mode-option"><span>Подтверждение ознакомления</span><input type="radio" name="revision-mode" checked={completionMode === 'acknowledge'} onChange={() => setCompletionMode('acknowledge')} /><span className="revision-mode-switch" aria-hidden="true" /></label><label className="revision-mode-option"><span>Полный тест после чтения</span><input type="radio" name="revision-mode" checked={completionMode === 'full_test'} onChange={() => setCompletionMode('full_test')} /><span className="revision-mode-switch" aria-hidden="true" /></label></fieldset>{completionMode === 'full_test' && sourcePicker}<button className="primary" type="button" disabled={saving || !date || !revisionTitle.trim() || !description.trim() || (completionMode === 'full_test' && (sourceTab === 'new' ? !selectedDraftId : !copyTestId))} onClick={() => setConfirmPublish(true)}>{saving ? 'Публикуем…' : 'Выпустить редакцию'}</button></div></div><aside className="revision-create-aside"><Info size={19} /><div><h3>Редакция — это версия статьи</h3><p>Создавайте новые редакции, фиксируйте изменения и назначайте обновления пользователям.</p></div><FileText className="revision-aside-art" size={108} strokeWidth={1.1} /></aside></section></div>}
    {confirmPublish && <div className="app-dialog-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmPublish(false) }}><section className="app-dialog" role="dialog" aria-modal="true" aria-label="Подтвердите выпуск редакции"><h2>Выпустить редакцию?</h2><p>Статья «{article.title}» · {new Date(`${date}T00:00:00`).toLocaleDateString('ru-RU')}. Назначения пользователям при выпуске не создаются.</p><div className="app-dialog-actions"><button type="button" onClick={() => setConfirmPublish(false)}>Отмена</button><button type="button" className="primary" disabled={saving} onClick={() => void publish()}>Выпустить редакцию</button></div></section></div>}
    </>}
    {editingTestId && <div className="revision-test-editor-overlay" role="presentation"><section className="revision-test-editor-dialog" role="dialog" aria-modal="true" aria-label="Редактор теста редакции"><TestEditor testId={editingTestId} backLabel="К созданию редакции" onBack={() => setEditingTestId(null)} /></section></div>}
  </>
}
