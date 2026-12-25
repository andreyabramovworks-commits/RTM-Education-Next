import GlassSelect from './GlassSelect'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { NodeSelection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { mediaEmbedNode } from './MediaEmbedNode'
import { articleImageNode } from './ArticleImageNode'
import { ParagraphIndent } from './ParagraphIndent'
import BackButton from './BackButton'
import LearnerLoading from './LearnerLoading'
import { appAlert, appConfirm } from './AppDialog'
import { Undo2, Redo2, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, List, ListOrdered, IndentDecrease, IndentIncrease, Eraser, Link2, Plus, ChevronDown, ChevronRight, Type, Highlighter, Folder, Search, Filter, Share2, X, FileText, PlaySquare, Play, Maximize2, Minimize2, RotateCw } from 'lucide-react'
import { googleEmbedNodes } from './GoogleEmbedNode'
import ArticleImageViewer from './ArticleImageViewer'
import guideRailsCover from '../assets/video-covers/ustanovka-napravlyayushchih.png'
import useVideoOrientation from './useVideoOrientation'

const RevisionPanel = lazy(() => import('./RevisionPanel'))

type Folder = { id: string; parent_id: string | null; title: string; description: string; sort_order?: number; cover_asset_id?: string | null; workflow_status?: string }
export type Article = { id: string; folder_id?: string; title: string; summary: string; body: Record<string, unknown>; is_video?: boolean; video_asset_ids?: string[]; row_version: number; updated_at?: string; revision_count?: number; workflow_status?: string }
type Catalog = { folders: Folder[]; articles: Article[]; has_more?: boolean }
type Department = { id: number; parent_id: number | null; head_bitrix_id?: number | null; title: string }
type GrantEmployee = { bitrix_id: number; name: string; photo_url: string | null; department_ids: number[] }
type MovePreview = { gained: { bitrix_id: number; name: string; article_count: number }[]; lost: { bitrix_id: number; name: string; article_count: number }[]; affected_article_count: number }
type CopyPreview = { title: string; folder_count: number; article_count: number; access: string }
type TrashPreview = { title: string; folder_count: number; article_count: number; message: string }
type TrashCatalog = { folders: (Folder & { deleted_at: string })[]; articles: (Article & { deleted_at: string })[] }
type BulkAction = 'move' | 'copy' | 'trash' | 'grant'
type BulkPreview = { item_count: number; folder_count: number; article_count: number; gained: unknown[]; lost: unknown[]; affected_article_count: number }
type GoogleSource = { article_id: string; article_title: string; file_id: string; source_url: string; source_kind: 'google_document' | 'google_spreadsheet' }
type VideoInfo = { id: string; embed_url: string | null; file_url: string | null; thumbnail_url?: string | null }
const base = '/education-next/api'

function VideoCard({ assetId, title, summary, folder, onOpen, onPlay, onManageAccess }: { assetId: string; title: string; summary: string; folder: string; onOpen: () => void; onPlay: (info: VideoInfo) => void; onManageAccess?: () => void }) {
  const [info, setInfo] = useState<VideoInfo | null>(null)
  const [posterFailed, setPosterFailed] = useState(false)
  const [posterLoaded, setPosterLoaded] = useState(false)
  useEffect(() => {
    let active = true
    api<VideoInfo>(`/media/${assetId}/info`).then(value => { if (active) setInfo(value) }).catch(() => {})
    return () => { active = false }
  }, [assetId])
  const cover = !posterFailed && info?.thumbnail_url ? info.thumbnail_url : info?.embed_url?.includes('/aa247f0b275374cc6411385a4c3e2dbb/') ? guideRailsCover : null
  return <div className="knowledge-video-card"><button type="button" className={`knowledge-video-poster${cover ? '' : ' is-fallback'}`} aria-label={`Смотреть видео: ${title}`} onClick={() => { if (info) onPlay(info) }} disabled={!info}>{(!cover || !posterLoaded) && <span className="knowledge-video-fallback-title">{title}</span>}{cover && <img className={posterLoaded ? 'is-loaded' : ''} src={cover} alt="" loading="lazy" onLoad={() => setPosterLoaded(true)} onError={() => setPosterFailed(true)} />}<Play size={29} fill="currentColor" /></button><div className="knowledge-video-card-body"><button type="button" className="knowledge-video-title" onClick={onOpen}>{title}</button><p>{summary}</p><div className="knowledge-video-meta">{folder && <span className="knowledge-video-folder"><Folder size={15} aria-hidden="true" /><span>{folder.replace(/^[\s\-–—]+/, '')}</span></span>}{onManageAccess && <button type="button" className="knowledge-video-access" onClick={onManageAccess}><Share2 size={15} aria-hidden="true" /> Настроить доступ</button>}</div></div></div>
}

function VideoPlayer({ video, onClose }: { video: { id: string; title: string; embed_url: string | null; file_url: string | null; thumbnail_url?: string | null }; onClose: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [rotated, setRotated] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [portrait, setPortrait] = useVideoOrientation(video.thumbnail_url || (video.embed_url?.includes('/aa247f0b275374cc6411385a4c3e2dbb/') ? guideRailsCover : null))
  const dialog = useRef<HTMLElement>(null)
  const enteredNative = useRef(false)
  const closeExpanded = useCallback(async () => {
    if (document.fullscreenElement === dialog.current) await document.exitFullscreen().catch(() => {})
    setExpanded(false)
    setRotated(false)
  }, [])
  const closePlayer = useCallback(async () => {
    if (document.fullscreenElement === dialog.current) await document.exitFullscreen().catch(() => {})
    onClose()
  }, [onClose])
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { if (expanded) void closeExpanded(); else void closePlayer() } }
    const onFullscreen = () => {
      if (document.fullscreenElement === dialog.current) enteredNative.current = true
      else if (enteredNative.current) { enteredNative.current = false; setExpanded(false); setRotated(false) }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFullscreen) }
  }, [closeExpanded, closePlayer, expanded])
  useEffect(() => {
    if (!expanded) return
    setControlsVisible(true)
    const timer = window.setTimeout(() => setControlsVisible(false), 3500)
    return () => window.clearTimeout(timer)
  }, [expanded])
  const openExpanded = async () => {
    if (window.innerWidth <= 760 && window.innerHeight > window.innerWidth && !portrait) setRotated(true)
    setExpanded(true)
    try { await dialog.current?.requestFullscreen?.() } catch { /* In Bitrix WebView the app viewport remains the fallback. */ }
  }
  return createPortal(<div className="knowledge-video-overlay" onMouseDown={event => { if (event.target === event.currentTarget) void closePlayer() }}><section ref={dialog} className={`${expanded ? 'is-expanded' : ''} ${rotated ? 'is-rotated' : ''} ${portrait ? 'is-portrait' : 'is-landscape'}`} role="dialog" aria-modal="true" aria-label={video.title} onPointerMove={() => { if (expanded && !controlsVisible) setControlsVisible(true) }}><header className="knowledge-video-dialog-header"><h2>{video.title}</h2><button type="button" className="knowledge-video-close" onClick={() => void closePlayer()} aria-label="Закрыть видео"><X size={20} /></button></header><div className="knowledge-video-stage">{video.embed_url ? <iframe title={video.title} src={video.embed_url} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /> : video.file_url ? <video src={video.file_url} controls autoPlay onLoadedMetadata={event => setPortrait(event.currentTarget.videoHeight > event.currentTarget.videoWidth * 1.15)} /> : <p>Видео недоступно.</p>}</div><div className={`knowledge-video-controls ${controlsVisible ? '' : 'is-idle'}`}><button type="button" onClick={() => setRotated(value => !value)} aria-label={rotated ? 'Вернуть положение видео' : 'Повернуть видео'} title={rotated ? 'Вернуть положение' : 'Повернуть видео'} aria-pressed={rotated}><RotateCw size={18} aria-hidden="true" /></button><button type="button" onClick={() => { if (expanded) void closeExpanded(); else void openExpanded() }} aria-label={expanded ? 'Свернуть видео' : 'На весь экран'} title={expanded ? 'Свернуть' : 'На весь экран'} aria-pressed={expanded}>{expanded ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}</button><button type="button" className="knowledge-video-full-close" onClick={() => void closePlayer()} aria-label="Закрыть видео" title="Закрыть"><X size={18} /></button></div></section></div>, document.body)
}
const workflowStatuses = [
  { value: 'planned', label: 'В планах' }, { value: 'draft', label: 'Черновик' },
  { value: 'development', label: 'В разработке' }, { value: 'approval', label: 'На согласовании' },
  { value: 'test_development', label: 'Тестирование в разработке' },
  { value: 'test_approval', label: 'Тестирование на согласовании' },
  { value: 'ready', label: 'Готов. Внедрить' }, { value: 'active', label: 'Действует' },
  { value: 'inactive', label: 'Не действует' }, { value: 'rework', label: 'Переработать' },
]

function GrantSelect({ label, value, options, onChange, searchable = false, values, onToggle }: { label: string; value: string; options: { value: string; label: string; extra?: ReactNode }[]; onChange: (value: string) => void; searchable?: boolean; values?: string[]; onToggle?: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 280 })
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const updatePosition = useCallback(() => {
    const box = trigger.current?.getBoundingClientRect()
    if (!box) return
    const width = Math.min(Math.max(box.width, label === 'Статус' ? 270 : box.width), window.innerWidth - 24)
    const below = window.innerHeight - box.bottom - 12
    const above = box.top - 12
    const desired = Math.min(320, (searchable ? 51 : 0) + Math.min(options.length, 6) * 50 + 16)
    const placeAbove = below < Math.min(desired, 190) && above > below
    const available = placeAbove ? above : below
    const maxHeight = Math.min(desired, Math.max(100, available))
    setPosition({ top: placeAbove ? Math.max(12, box.top - maxHeight - 6) : box.bottom + 6,
      left: Math.max(12, Math.min(box.left, window.innerWidth - width - 12)), width, maxHeight })
  }, [label, options.length, searchable])
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    const scroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) updatePosition() }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', scroll)
    window.addEventListener('scroll', scroll, true)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); window.removeEventListener('resize', scroll); window.removeEventListener('scroll', scroll, true) }
  }, [open, updatePosition])
  const visible = searchable ? options.filter(option => option.label.toLocaleLowerCase('ru').includes(search.toLocaleLowerCase('ru'))) : options
  function toggleOpen() {
    if (!open) { updatePosition(); setSearch('') }
    setOpen(!open)
  }
  return <div className="grant-select" ref={root}><span className="grant-select-label">{label}</span><button ref={trigger} type="button" aria-label={label} aria-expanded={open} onClick={toggleOpen}>{values?.length ? `Выбрано: ${values.length}` : options.find(option => option.value === value)?.label ?? `Выберите ${label.toLocaleLowerCase('ru')}`}<ChevronDown size={17} aria-hidden="true" /></button>{open && createPortal(<div ref={menu} className="grant-select-options grant-select-portal" role="listbox" aria-multiselectable={!!values} aria-label={label} style={{ top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight }}>{searchable && <input autoFocus aria-label={`Поиск: ${label}`} placeholder={label === 'Сотрудники' ? 'Поиск по имени' : 'Поиск по отделу'} value={search} onChange={event => setSearch(event.target.value)} />}{visible.map(option => <button type="button" role="option" aria-selected={values ? values.includes(option.value) : option.value === value} key={option.value} onClick={() => { if (values) { onToggle?.(option.value); setSearch('') } else { onChange(option.value); setOpen(false) } }}><span className="grant-option-name">{values && <span className="grant-option-check" aria-hidden="true">{values.includes(option.value) ? '✓' : ''}</span>}{option.label}</span>{option.extra}</button>)}{visible.length === 0 && <p>Ничего не найдено</p>}</div>, document.body)}</div>
}

function EmployeeAvatar({ person }: { person: GrantEmployee }) {
  return <span className="grant-avatar" title={person.name}>{person.photo_url ? <img src={person.photo_url} alt="" referrerPolicy="no-referrer" /> : person.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>
}

function DepartmentAccessPreview({ department, children, employees, includeChildren }: {
  department: Department; children: Department[]; employees: GrantEmployee[]; includeChildren: boolean
}) {
  const departmentIds = new Set([department.id, ...(includeChildren ? children.map(child => child.id) : [])])
  const members = employees.filter(person => person.bitrix_id === department.head_bitrix_id || person.department_ids.some(id => departmentIds.has(id)))
    .sort((a, b) => Number(b.bitrix_id === department.head_bitrix_id) - Number(a.bitrix_id === department.head_bitrix_id) || a.name.localeCompare(b.name, 'ru'))
  return <div className="grant-department-preview">
    <span className="grant-department-avatars" aria-label={`Сотрудников: ${members.length}`}>{members.slice(0, 10).map(person => <EmployeeAvatar key={person.bitrix_id} person={person} />)}{members.length > 10 && <span className="grant-avatar grant-overflow">+{members.length - 10}</span>}</span>
    {includeChildren && <span className="grant-department-children">{children.length ? `${children.length} подотделов: ${children.map(child => child.title).join(', ')}` : 'Подотделов нет'}</span>}
  </div>
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options })
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { detail?: string } | null
    throw new Error(error?.detail || `Не удалось выполнить действие (${response.status}).`)
  }
  return response.json() as Promise<T>
}

export function ArticleView({ article, editable, onSave, onDirtyChange, sourceMode, assignmentId, hideTitle = false, videoToggleHost }: {
  article: Article; editable: boolean; onSave: (article: Article, body: Record<string, unknown>) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void; sourceMode?: 'knowledge' | 'course'; assignmentId?: string; hideTitle?: boolean; videoToggleHost?: HTMLElement | null
}) {
  const [title, setTitle] = useState(article.title)
  const [summary, setSummary] = useState(article.summary)
  const [isVideo, setIsVideo] = useState(Boolean(article.is_video))
  const [busy, setBusy] = useState(false)
  const [mediaBusy, setMediaBusy] = useState(false)
  const [mediaError, setMediaError] = useState('')
  const [expandedImage, setExpandedImage] = useState<{ src: string; alt: string } | null>(null)
  const [linkForm, setLinkForm] = useState<'rutube' | 'google' | 'google-source' | 'link' | null>(null)
  const [insertOpen, setInsertOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [linkValue, setLinkValue] = useState('')
  const [linkLabel, setLinkLabel] = useState('')
  const [googleSources, setGoogleSources] = useState<GoogleSource[]>([])
  const [selectedGoogle, setSelectedGoogle] = useState('')
  const [googleSearch, setGoogleSearch] = useState('')
  const linkSelection = useRef<{ from: number; to: number } | null>(null)
  const [saveError, setSaveError] = useState('')
  const [draftSeq, setDraftSeq] = useState(0)
  const [savedSeq, setSavedSeq] = useState(0)
  useEffect(() => {
    if (!expandedImage) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpandedImage(null) }
    document.addEventListener('keydown', close)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', close) }
  }, [expandedImage])
  const [, setToolbarTick] = useState(0)
  const draftSeqRef = useRef(0)
  const savingRef = useRef(false)
  const saveDraftRef = useRef<() => Promise<void>>(() => Promise.resolve())
  const videoInput = useRef<HTMLInputElement>(null)
  const audioInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const insertRef = useRef<HTMLDivElement>(null)
  const contextRef = useRef<HTMLDivElement>(null)
  function markDirty() {
    draftSeqRef.current += 1
    setDraftSeq(draftSeqRef.current)
    setSaveError('')
  }
  const editor = useEditor({ extensions: [StarterKit, TableKit, TextStyleKit, ParagraphIndent,
    TextAlign.configure({ types: ['heading', 'paragraph'] }), Highlight.configure({ multicolor: true }),
    TaskList, TaskItem.configure({ nested: true }), articleImageNode, mediaEmbedNode(assignmentId),
    ...googleEmbedNodes(article.id)], content: article.body,
    editable, immediatelyRender: false, onUpdate: () => { if (editable) markDirty() },
    onBlur: () => { if (editable) void saveDraftRef.current() },
    onSelectionUpdate: () => setToolbarTick(value => value + 1) }, [article.id, assignmentId, editable])
  const bodyContent = article.body?.content
  const meaningfulContent = Array.isArray(bodyContent) ? bodyContent.filter((node: { type?: string; content?: { type?: string; text?: string }[] }) =>
    node?.type !== 'paragraph' || (Array.isArray(node.content) && node.content.some(child => child.type !== 'text' || child.text?.trim()))) : []
  const googleOnly = !editable && meaningfulContent.length === 1 && meaningfulContent[0]?.type === 'google_document'
  function insertBlock(node: Record<string, unknown>) {
    if (!editor) return
    const selection = editor.state.selection
    if (selection instanceof NodeSelection) editor.chain().focus().insertContentAt(selection.to, node).run()
    else editor.chain().focus().insertContent(node).run()
  }

  useEffect(() => {
    if (!editable) return
    let active = true
    fetch(`${base}/google/admin/sources`, { credentials: 'include' })
      .then(async response => {
        if (!response.ok) throw new Error('Не удалось получить документы Базы знаний.')
        return response.json() as Promise<GoogleSource[]>
      })
      .then(value => { if (active) setGoogleSources(value) })
      .catch(cause => { if (active) setMediaError((cause as Error).message) })
    return () => { active = false }
  }, [sourceMode, editable])

  const saveDraft = useCallback(async () => {
    if (!editor || savingRef.current || draftSeqRef.current === savedSeq) return
    savingRef.current = true; setBusy(true); setSaveError('')
    const savingSeq = draftSeqRef.current
    try {
      await onSave({ ...article, title, summary, is_video: isVideo }, editor.getJSON())
      setSavedSeq(savingSeq)
    } catch (e) { setSaveError((e as Error).message || 'Не удалось сохранить черновик.') }
    finally { savingRef.current = false; setBusy(false) }
  }, [editor, onSave, article, title, summary, isVideo, savedSeq])
  saveDraftRef.current = saveDraft

  useEffect(() => {
    if (!editable || draftSeq <= savedSeq || busy || saveError) return
    const timer = setTimeout(() => { void saveDraft() }, 1000)
    return () => clearTimeout(timer)
  }, [editable, draftSeq, savedSeq, busy, saveError, saveDraft])

  useEffect(() => {
    if (!editable || draftSeq <= savedSeq) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [editable, draftSeq, savedSeq])

  useEffect(() => { onDirtyChange?.(editable && draftSeq > savedSeq) }, [editable, draftSeq, savedSeq, onDirtyChange])

  useEffect(() => {
    if (!insertOpen && !contextMenu) return
    const dismiss = (event: MouseEvent) => {
      if (insertRef.current?.contains(event.target as Node) || contextRef.current?.contains(event.target as Node)) return
      setInsertOpen(false); setContextMenu(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setInsertOpen(false); setContextMenu(null) }
    }
    document.addEventListener('mousedown', dismiss)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', dismiss); document.removeEventListener('keydown', escape) }
  }, [insertOpen, contextMenu])

  async function addFile(file: File | undefined, kind: 'video' | 'audio' | 'image') {
    if (!file || !editor) return
    setMediaBusy(true); setMediaError('')
    try {
      const body = new FormData(); body.append('kind', kind); body.append('file', file)
      const response = await fetch(`${base}/admin/media/upload`, { method: 'POST', credentials: 'include', body })
      if (!response.ok) throw new Error(response.status === 413 ? 'Файл слишком большой.' : 'Не удалось загрузить файл. Проверьте формат.')
      const asset = await response.json() as { id: string }
      insertBlock(kind === 'image'
        ? { type: 'articleImage', attrs: { assetId: asset.id, alt: file.name } }
        : { type: 'mediaEmbed', attrs: { assetId: asset.id, caption: '' } })
    } catch (e) { setMediaError((e as Error).message) } finally { setMediaBusy(false) }
  }

  async function addRutube(url: string) {
    if (!editor) return
    setMediaBusy(true); setMediaError('')
    try {
      const response = await fetch(`${base}/admin/media/rutube`, { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, title: 'Видео RUTUBE' }) })
      if (!response.ok) throw new Error('Не удалось добавить видео. Проверьте ссылку RUTUBE.')
      const asset = await response.json() as { id: string }
      insertBlock({ type: 'mediaEmbed', attrs: { assetId: asset.id, caption: '' } })
      setLinkForm(null); setLinkValue('')
    } catch (e) { setMediaError((e as Error).message) } finally { setMediaBusy(false) }
  }
  async function addGoogleDocument(url: string) {
    if (!editor) return
    const match = /^https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]{8,200})(?:\/|$)/.exec(url)
    if (!match) { setMediaError('Укажите ссылку на Google Документ.'); return }
    setMediaError('')
    try {
      const response = await fetch(`${base}/google/admin/documents/${match[1]}/verify`, { credentials: 'include' })
      if (!response.ok) throw new Error(response.status === 403 ? 'Google запретил чтение документа через API. Проверьте ограничения на копирование и скачивание в настройках документа.' : 'Серверу не удалось прочитать Google Документ. Проверьте доступ к нему.')
      insertBlock({ type: 'google_document', attrs: {
        fileId: match[1], sourceUrl: `https://docs.google.com/document/d/${match[1]}/edit`,
      } })
      setLinkForm(null); setLinkValue('')
    } catch (cause) { setMediaError((cause as Error).message) }
  }
  function insertSelectedGoogle() {
    const source = googleSources.find(value => `${value.article_id}:${value.file_id}` === selectedGoogle)
    if (source && editor) insertBlock({ type: source.source_kind, attrs: {
      fileId: source.file_id, sourceUrl: source.source_url,
    } })
  }
  function addLink(url: string) {
    if (!editor) return
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'https:') throw new Error('Используйте ссылку HTTPS.')
      const label = linkLabel.trim()
      if (!label) throw new Error('Введите название ссылки.')
      const selection = linkSelection.current
      editor.chain().focus().setTextSelection(selection && selection.to <= editor.state.doc.content.size ? selection : editor.state.selection)
        .insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href: parsed.toString(), target: '_blank' } }] }).run()
      linkSelection.current = null
      setLinkForm(null); setLinkValue(''); setLinkLabel('')
    } catch { setMediaError('Укажите корректную ссылку HTTPS.') }
  }
  function changeIndent(direction: 1 | -1) {
    if (!editor) return
    if (editor.isActive('taskItem')) {
      if (direction > 0) editor.chain().focus().sinkListItem('taskItem').run()
      else editor.chain().focus().liftListItem('taskItem').run()
      return
    }
    if (editor.isActive('listItem')) {
      if (direction > 0) editor.chain().focus().sinkListItem('listItem').run()
      else editor.chain().focus().liftListItem('listItem').run()
      return
    }
    const type = editor.isActive('heading') ? 'heading' : 'paragraph'
    const level = Number(editor.getAttributes(type).indentLevel || 0)
    editor.chain().focus().updateAttributes(type, { indentLevel: Math.max(0, Math.min(8, level + direction)) }).run()
  }
  function insertActions(close: () => void) {
    return <>
      <button type="button" onClick={() => { editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); close() }}>Таблица</button>
      <button type="button" disabled={!editor?.can().addRowAfter()} onClick={() => { editor?.chain().focus().addRowAfter().run(); close() }}>Добавить строку таблицы</button>
      <button type="button" disabled={!editor?.can().addColumnAfter()} onClick={() => { editor?.chain().focus().addColumnAfter().run(); close() }}>Добавить столбец таблицы</button>
      <button type="button" disabled={mediaBusy} onClick={() => { setLinkForm('rutube'); setLinkValue(''); close() }}>Видео RUTUBE</button>
      <button type="button" disabled={mediaBusy} onClick={() => { setLinkForm('google'); setLinkValue(''); close() }}>Google Документ по ссылке</button>
      <button type="button" disabled={mediaBusy} onClick={() => { setLinkForm('google-source'); setGoogleSearch(''); close() }}>Google Документ из Базы знаний</button>
      <button type="button" disabled={mediaBusy} onClick={() => { videoInput.current?.click(); close() }}>Загрузить видео</button>
      <button type="button" disabled={mediaBusy} onClick={() => { audioInput.current?.click(); close() }}>Загрузить аудио</button>
      <button type="button" disabled={mediaBusy} onClick={() => { imageInput.current?.click(); close() }}>Изображение</button>
    </>
  }
  const videoToggle = <label className="knowledge-video-toggle"><input type="checkbox" checked={isVideo} onChange={event => { setIsVideo(event.target.checked); markDirty() }} /><span className="knowledge-video-switch" aria-hidden="true" /><span>Видеостатья</span></label>
  return <div className="article-page">
    {editable ? <>{videoToggleHost ? createPortal(videoToggle, videoToggleHost) : sourceMode !== 'knowledge' && videoToggle}<div className="article-title-bar"><input aria-label="Название статьи" value={title} onChange={e => { setTitle(e.target.value); markDirty() }} /></div><label className="article-summary-field">Краткое описание<textarea value={summary} onChange={e => { setSummary(e.target.value); markDirty() }} /></label></> : <>{!hideTitle && !googleOnly && <h1>{article.title}</h1>}{article.summary && <p>{article.summary}</p>}</>}
    {editable && <div className="editor-toolbar" aria-label="Форматирование статьи">
      <div className="editor-tool-group"><button type="button" aria-label="Отменить" title="Отменить" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}><Undo2 /></button><button type="button" aria-label="Повторить" title="Повторить" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}><Redo2 /></button></div>
      <div className="editor-tool-group"><GlassSelect aria-label="Стиль абзаца" value={editor?.isActive('heading', { level: 1 }) ? 'h1' : editor?.isActive('heading', { level: 2 }) ? 'h2' : editor?.isActive('heading', { level: 3 }) ? 'h3' : 'p'} onChange={event => {
        const value = event.target.value
        if (value === 'p') editor?.chain().focus().setParagraph().run()
        else editor?.chain().focus().setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 }).run()
      }}><option value="p">Обычный текст</option><option value="h1">Заголовок 1</option><option value="h2">Заголовок 2</option><option value="h3">Заголовок 3</option></GlassSelect>
      <button type="button" className="editor-new-paragraph" title="Добавить обычный текст после текущего абзаца" onClick={() => { if (!editor) return; editor.chain().focus().setTextSelection(editor.state.selection.$from.end()).keyboardShortcut('Enter').setParagraph().run() }}>Новый абзац</button>
      <GlassSelect aria-label="Шрифт" value={editor?.getAttributes('textStyle').fontFamily || ''} onChange={event => editor?.chain().focus().setFontFamily(event.target.value).run()}><option value="">Шрифт</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option><option value="Times New Roman">Times New Roman</option><option value="Verdana">Verdana</option></GlassSelect>
      <GlassSelect aria-label="Размер шрифта" value={editor?.getAttributes('textStyle').fontSize || ''} onChange={event => editor?.chain().focus().setFontSize(event.target.value).run()}><option value="">Размер</option>{[10, 12, 14, 16, 18, 24, 32].map(size => <option key={size} value={`${size}px`}>{size}</option>)}</GlassSelect></div>
      <div className="editor-tool-group"><button type="button" aria-label="Жирный" title="Жирный" aria-pressed={editor?.isActive('bold') || false} className={editor?.isActive('bold') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold /></button>
      <button type="button" aria-label="Курсив" title="Курсив" aria-pressed={editor?.isActive('italic') || false} className={editor?.isActive('italic') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic /></button>
      <button type="button" aria-label="Подчёркивание" title="Подчёркивание" aria-pressed={editor?.isActive('underline') || false} className={editor?.isActive('underline') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleUnderline().run()}><Underline /></button>
      <label className="editor-color-tool" title="Цвет текста"><Type aria-hidden="true"/><input aria-label="Цвет текста" type="color" value={/^#[0-9a-f]{6}$/i.test(editor?.getAttributes('textStyle').color || '') ? editor?.getAttributes('textStyle').color : '#30271c'} onChange={event => editor?.chain().focus().setColor(event.target.value).run()} /></label>
      <label className="editor-color-tool" title="Выделение цветом"><Highlighter aria-hidden="true"/><input aria-label="Цвет выделения" type="color" value={/^#[0-9a-f]{6}$/i.test(editor?.getAttributes('textStyle').backgroundColor || '') ? editor?.getAttributes('textStyle').backgroundColor : '#ffe680'} onChange={event => editor?.chain().focus().setBackgroundColor(event.target.value).run()} /></label>
      <button type="button" aria-label="Ссылка" title="Ссылка" onMouseDown={event => event.preventDefault()} onClick={() => { linkSelection.current = editor ? { from: editor.state.selection.from, to: editor.state.selection.to } : null; setLinkForm('link'); setLinkValue(editor?.getAttributes('link').href || ''); setLinkLabel(editor ? editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ') : '') }}><Link2 /></button></div>
      <div className="editor-tool-group"><button type="button" aria-label="По левому краю" aria-pressed={editor?.isActive({ textAlign: 'left' }) || false} onClick={() => editor?.chain().focus().setTextAlign('left').run()}><AlignLeft /></button><button type="button" aria-label="По центру" aria-pressed={editor?.isActive({ textAlign: 'center' }) || false} onClick={() => editor?.chain().focus().setTextAlign('center').run()}><AlignCenter /></button><button type="button" aria-label="По правому краю" aria-pressed={editor?.isActive({ textAlign: 'right' }) || false} onClick={() => editor?.chain().focus().setTextAlign('right').run()}><AlignRight /></button>
      <GlassSelect aria-label="Межстрочный интервал" value={editor?.getAttributes('textStyle').lineHeight || ''} onChange={event => editor?.chain().focus().setLineHeight(event.target.value).run()}><option value="">Интервал</option><option value="1">1</option><option value="1.15">1,15</option><option value="1.5">1,5</option><option value="2">2</option></GlassSelect></div>
      <div className="editor-tool-group"><button type="button" aria-label="Маркированный список" aria-pressed={editor?.isActive('bulletList') || false} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List /></button><button type="button" aria-label="Нумерованный список" aria-pressed={editor?.isActive('orderedList') || false} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered /></button>
      <button type="button" aria-label="Уменьшить отступ" title="Уменьшить отступ" onClick={() => changeIndent(-1)}><IndentDecrease /></button><button type="button" aria-label="Увеличить отступ" title="Увеличить отступ" onClick={() => changeIndent(1)}><IndentIncrease /></button>
      <button type="button" aria-label="Очистить форматирование" title="Очистить форматирование" onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}><Eraser /></button></div>
      <div className="editor-tool-group editor-insert-wrap" ref={insertRef}><button type="button" className="editor-insert-trigger" aria-label="Вставка" title="Вставка" aria-expanded={insertOpen} aria-controls="article-insert-menu" onClick={() => { setContextMenu(null); setInsertOpen(value => !value) }}><Plus /><ChevronDown /></button>
        {insertOpen && <div className="editor-insert-menu" id="article-insert-menu" aria-label="Вставить в статью">{insertActions(() => setInsertOpen(false))}</div>}
      </div>
    </div>}
    {editable && linkForm && <div className="knowledge-move-overlay knowledge-link-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !mediaBusy) setLinkForm(null) }}><form className="panel create-knowledge-form knowledge-link-dialog" role="dialog" aria-modal="true" aria-label={linkForm === 'link' ? 'Добавить ссылку' : linkForm === 'rutube' ? 'Добавить видео RUTUBE' : 'Добавить Google Документ'} onSubmit={event => { event.preventDefault(); const url = linkValue.trim(); if (!url && linkForm !== 'google-source') return; if (linkForm === 'rutube') void addRutube(url); else if (linkForm === 'google') void addGoogleDocument(url); else if (linkForm === 'google-source') { insertSelectedGoogle(); setLinkForm(null) } else addLink(url) }}><h2>{linkForm === 'link' ? 'Добавить ссылку' : linkForm === 'rutube' ? 'Видео RUTUBE' : linkForm === 'google-source' ? 'Документ из Базы знаний' : 'Google Документ'}</h2>{linkForm !== 'google-source' && <label>{linkForm === 'rutube' ? 'Ссылка на видео RUTUBE' : linkForm === 'google' ? 'Ссылка на Google Документ' : 'Ссылка HTTPS'}<input autoFocus type="url" required value={linkValue} onChange={event => setLinkValue(event.target.value)} placeholder="https://" /></label>}{linkForm === 'google-source' && <div className="google-source-picker"><input autoFocus aria-label="Поиск документа в Базе знаний" placeholder="Найти статью с Google Документом" value={googleSearch} onChange={event => setGoogleSearch(event.target.value)} /><div className="google-source-results" role="listbox" aria-label="Документы Базы знаний">{googleSources.filter(source => source.article_title.toLocaleLowerCase('ru').includes(googleSearch.toLocaleLowerCase('ru'))).map(source => <button type="button" role="option" aria-selected={selectedGoogle === `${source.article_id}:${source.file_id}`} key={`${source.article_id}:${source.file_id}`} onClick={() => setSelectedGoogle(`${source.article_id}:${source.file_id}`)}><FileText size={17} /><span>{source.article_title}</span>{selectedGoogle === `${source.article_id}:${source.file_id}` && '✓'}</button>)}{googleSources.length === 0 && <p>В Базе знаний пока нет Google Документов.</p>}</div></div>}{linkForm === 'link' && <label>Название ссылки<input aria-label="Название ссылки" required maxLength={240} value={linkLabel} onChange={event => setLinkLabel(event.target.value)} placeholder="Текст, который увидит читатель" /></label>}<div className="review-actions"><button type="button" onClick={() => { setLinkForm(null); setLinkValue(''); setLinkLabel('') }}>Отмена</button><button className="primary" type="submit" disabled={mediaBusy || (linkForm === 'google-source' ? !selectedGoogle : !linkValue.trim() || (linkForm === 'link' && !linkLabel.trim()))}>Добавить</button></div></form></div>}
    {editable && <><input ref={videoInput} hidden type="file" accept=".mp4,.webm,.mov" onChange={event => { void addFile(event.target.files?.[0], 'video'); event.target.value = '' }} /><input ref={audioInput} hidden type="file" accept=".mp3,.wav" onChange={event => { void addFile(event.target.files?.[0], 'audio'); event.target.value = '' }} /><input ref={imageInput} hidden type="file" accept=".png,.jpg,.jpeg,.webp" onChange={event => { void addFile(event.target.files?.[0], 'image'); event.target.value = '' }} /></>}
    {mediaError && <div role="alert" className="error article-media-error">{mediaError}</div>}
    {saveError && <div role="alert" className="error">Автосохранение не удалось: {saveError}</div>}
    <EditorContent editor={editor} className="article-editor" onClick={editable ? undefined : event => { const image = event.target; if (image instanceof HTMLImageElement && image.src) setExpandedImage({ src: image.src, alt: image.alt }) }} onKeyDown={editable ? undefined : event => { const image = event.target; if (image instanceof HTMLImageElement && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setExpandedImage({ src: image.src, alt: image.alt }) } }} onContextMenu={editable ? event => { event.preventDefault(); setInsertOpen(false); setContextMenu({ x: Math.min(event.clientX, window.innerWidth - 240), y: Math.min(event.clientY, window.innerHeight - 320) }) } : undefined} />
    {expandedImage && createPortal(<ArticleImageViewer src={expandedImage.src} alt={expandedImage.alt || 'Изображение статьи'} onClose={() => setExpandedImage(null)} />, document.body)}
    {editable && contextMenu && <div ref={contextRef} className="editor-context-menu editor-insert-menu" style={window.innerWidth <= 760 ? undefined : { left: contextMenu.x, top: contextMenu.y }} aria-label="Действия с текстом">{insertActions(() => setContextMenu(null))}</div>}
    {editable && <div className="course-actions article-save-actions"><button className="primary" disabled={busy || mediaBusy || !editor || draftSeq <= savedSeq} onClick={() => { void saveDraft() }}>Сохранить статью</button><span role="status">{mediaBusy ? 'Загружается медиа…' : busy ? 'Сохраняется…' : saveError ? 'Ошибка сохранения' : draftSeq > savedSeq ? 'Не сохранено' : 'Сохранено'}</span></div>}
  </div>
}

export default function KnowledgePanel({ mode, role, initialArticleId = '', initialFolderId = '', initialRevisionId = '', legacyRevisionSearch = false }: {
  mode: 'admin' | 'user'; role: string; initialArticleId?: string; initialFolderId?: string; initialRevisionId?: string; legacyRevisionSearch?: boolean
}) {
  const [catalog, setCatalog] = useState<Catalog>({ folders: [], articles: [] })
  const [openedArticle, setOpenedArticle] = useState<Article | null>(null)
  const [pageOffset, setPageOffset] = useState(0)
  const [hasMoreArticles, setHasMoreArticles] = useState(false)
  const [pageLoading, setPageLoading] = useState(false)
  const [pageRevision, setPageRevision] = useState(0)
  const [folderId, setFolderId] = useState('')
  const [articleId, setArticleId] = useState('')
  const folderScrollPositions = useRef(new Map<string, number>())
  const nextScrollPosition = useRef(0)
  useLayoutEffect(() => { window.scrollTo(0, nextScrollPosition.current) }, [folderId, articleId])
  const [showRevisions, setShowRevisions] = useState(false)
  const [search, setSearch] = useState('')
  const [searchAll, setSearchAll] = useState(true)
  const [viewMode, setViewMode] = useState<'list' | 'flat' | 'video'>('list')
  const [playingVideo, setPlayingVideo] = useState<{ id: string; title: string; embed_url: string | null; file_url: string | null; thumbnail_url?: string | null } | null>(null)
  const [videoToggleHost, setVideoToggleHost] = useState<HTMLElement | null>(null)
  const [selectedObjects, setSelectedObjects] = useState<string[]>([])
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null)
  const [reorderTarget, setReorderTarget] = useState<{ id: string; side: 'before' | 'after' } | null>(null)
  const [contextObject, setContextObject] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [contextMenuPosition, setContextMenuPosition] = useState<{ top: number; left: number } | null>(null)
  useEffect(() => {
    if (!contextObject) return
    const close = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.knowledge-object-menu-portal, .knowledge-object-actions')) setContextObject(null)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setContextObject(null) }
    const scroll = (event: Event) => { if (!(event.target as Element)?.closest?.('.knowledge-object-menu-portal')) setContextObject(null) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    window.addEventListener('scroll', scroll, true)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); window.removeEventListener('scroll', scroll, true) }
  }, [contextObject])
  const [backgroundMenu, setBackgroundMenu] = useState<{ x: number; y: number } | null>(null)
  const backgroundMenuRef = useRef<HTMLDivElement>(null)
  const lastSelected = useRef<string | null>(null)
  const dragging = useRef<{ type: 'folder' | 'article'; id: string; keys: string[] } | null>(null)
  useEffect(() => {
    if (!backgroundMenu) return
    const close = (event: PointerEvent) => { if (!backgroundMenuRef.current?.contains(event.target as Node)) setBackgroundMenu(null) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setBackgroundMenu(null) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [backgroundMenu])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [catalogLoaded, setCatalogLoaded] = useState(false)
  const [departments, setDepartments] = useState<Department[]>([])
  const [grantEmployees, setGrantEmployees] = useState<GrantEmployee[]>([])
  const [grantTarget, setGrantTarget] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [subjectType, setSubjectType] = useState<'employee' | 'department' | 'subdepartment' | 'department_head'>('employee')
  const [subjectId, setSubjectId] = useState('')
  const [grantSelections, setGrantSelections] = useState<Record<'employee' | 'department' | 'subdepartment' | 'department_head', string[]>>({ employee: [], department: [], subdepartment: [], department_head: [] })
  const [grantBusy, setGrantBusy] = useState(false)
  const [existingGrants, setExistingGrants] = useState<{ id: string; subject_type: string; subject_id: string }[]>([])
  const [grantsExpanded, setGrantsExpanded] = useState(true)
  useEffect(() => { setGrantSelections({ employee: [], department: [], subdepartment: [], department_head: [] }) }, [grantTarget?.type, grantTarget?.id])
  useEffect(() => {
    if (!grantTarget) { setExistingGrants([]); return }
    let active = true
    api<{ id: string; subject_type: string; subject_id: string }[]>(`/admin/knowledge/grants?target_type=${grantTarget.type}&target_id=${grantTarget.id}`)
      .then(rows => { if (active) setExistingGrants(rows) }).catch(cause => { if (active) setError((cause as Error).message) })
    return () => { active = false }
  }, [grantTarget?.type, grantTarget?.id])
  const [moveTarget, setMoveTarget] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [moveTitle, setMoveTitle] = useState('')
  const [destinationId, setDestinationId] = useState('')
  const [moveFolderSearch, setMoveFolderSearch] = useState('')
  const [moveBrowseFolderId, setMoveBrowseFolderId] = useState('')
  const [movePreview, setMovePreview] = useState<MovePreview | null>(null)
  const [copyTarget, setCopyTarget] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [copyDestinationId, setCopyDestinationId] = useState('')
  const [copyTitle, setCopyTitle] = useState('')
  const [copyFolderSearch, setCopyFolderSearch] = useState('')
  const [copyPreview, setCopyPreview] = useState<CopyPreview | null>(null)
  const [copyBusy, setCopyBusy] = useState(false)
  const [trashTarget, setTrashTarget] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [trashPreview, setTrashPreview] = useState<TrashPreview | null>(null)
  const [trashBusy, setTrashBusy] = useState(false)
  const [trashCatalog, setTrashCatalog] = useState<TrashCatalog | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<{ type: 'folder' | 'article'; id: string } | null>(null)
  const [restoreTitle, setRestoreTitle] = useState('')
  const [restoreDestinationId, setRestoreDestinationId] = useState('')
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null)
  const [bulkDestinationId, setBulkDestinationId] = useState('')
  const [bulkPreview, setBulkPreview] = useState<BulkPreview | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [articleDirty, setArticleDirty] = useState(false)
  const [legacyLinkError, setLegacyLinkError] = useState('')
  const [importPreview, setImportPreview] = useState<{ folders: number; articles: number;
    already_imported?: boolean; imported_folders?: number; imported_articles?: number; new_folders: number; new_articles: number; google_documents?: number; google_spreadsheets?: number; external_links: number[];
    warnings: { row: number; reason: string }[] } | null>(null)
  const [importBusy, setImportBusy] = useState(false)
  const [createForm, setCreateForm] = useState<'folder' | 'article' | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    if (!createForm) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !creating) setCreateForm(null) }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [createForm, creating])
  const [coverBusy, setCoverBusy] = useState(false)
  const coverInput = useRef<HTMLInputElement>(null)
  const canEdit = mode === 'admin' && ['editor', 'admin', 'developer'].includes(role)
  const canManage = mode === 'admin' && ['admin', 'developer'].includes(role)
  const selected = openedArticle?.id === articleId ? openedArticle : undefined
  const selectedFolder = catalog.folders.find(folder => folder.id === folderId)

  async function reload() {
    const data = await api<Catalog>(`${mode === 'admin' ? '/admin/knowledge' : '/knowledge'}?limit=0`)
    setCatalog(data)
    setCatalogLoaded(true)
    setPageOffset(0); setPageRevision(value => value + 1)
    setFolderId(current => current && data.folders.some(folder => folder.id === current) ? current : '')
  }

  async function changeWorkflowStatus(type: 'folder' | 'article', id: string, status: string) {
    setError('')
    try {
      const result = await api<{ workflow_status: string }>(`/admin/knowledge/${type}/${id}/workflow-status`, {
        method: 'PUT', body: JSON.stringify({ status }),
      })
      setCatalog(current => ({ folders: current.folders.map(row => type === 'folder' && row.id === id ? { ...row, workflow_status: result.workflow_status } : row),
        articles: current.articles.map(row => type === 'article' && row.id === id ? { ...row, workflow_status: result.workflow_status } : row) }))
    } catch (cause) { setError((cause as Error).message) }
  }

  useEffect(() => {
    let mounted = true
    api<Catalog>(mode === 'admin' && legacyRevisionSearch ? '/admin/knowledge' : `${mode === 'admin' ? '/admin/knowledge' : '/knowledge'}?limit=0`).then(data => {
      if (!mounted) return
      setCatalog(data); setCatalogLoaded(true); setFolderId(initialFolderId)
      if (initialArticleId && !legacyRevisionSearch) setArticleId(initialArticleId)
      if (mode === 'admin' && legacyRevisionSearch) {
        const linkedArticle = data.articles.find(article => article.id === initialArticleId)
        if (linkedArticle) { setArticleId(linkedArticle.id); setFolderId(linkedArticle.folder_id ?? ''); setShowRevisions(true) }
        else { setSearchAll(true); setLegacyLinkError(initialArticleId
          ? 'Статья из прежней ссылки не найдена. Найдите её через поиск по Базе знаний.'
          : 'Прежний раздел редакций находится внутри статей. Найдите статью через поиск по Базе знаний.') }
      }
    }).catch(e => { if (mounted) setError((e as Error).message) }).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [mode, legacyRevisionSearch, initialArticleId, initialFolderId])

  useEffect(() => {
    if (!catalogLoaded) return
    if (viewMode === 'list' && !folderId && !(searchAll && search.trim())) {
      setCatalog(current => ({ ...current, articles: [] }))
      setHasMoreArticles(false)
      setPageLoading(false)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ limit: '60', offset: String(pageOffset) })
      if (viewMode === 'video') params.set('videos_only', 'true')
      if (viewMode === 'video') {
        if (folderId && (!search.trim() || !searchAll)) params.set('folder_id', folderId)
        if (search.trim()) params.set('search', search.trim())
      }
      else if (viewMode !== 'list' || searchAll && search.trim()) {
        if (search.trim()) params.set('search', search.trim())
      }
      else {
        if (folderId) params.set('folder_id', folderId)
        if (search.trim()) params.set('search', search.trim())
      }
      setPageLoading(true)
      api<Catalog>(`${mode === 'admin' ? '/admin/knowledge' : '/knowledge'}?${params}`, { signal: controller.signal }).then(data => {
        setCatalog(current => ({ ...current, folders: data.folders,
          articles: pageOffset ? [...current.articles, ...data.articles] : data.articles }))
        setHasMoreArticles(Boolean(data.has_more))
      }).catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
        .finally(() => { if (!controller.signal.aborted) setPageLoading(false) })
    }, search ? 220 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [mode, catalogLoaded, folderId, search, searchAll, viewMode, pageOffset, pageRevision])

  useEffect(() => { setPageOffset(0); setHasMoreArticles(false) }, [mode, folderId, search, searchAll])
  useEffect(() => {
    if (!articleId) { setOpenedArticle(null); return }
    let active = true
    setOpenedArticle(null)
    api<Article>(`/knowledge/articles/${articleId}`).then(article => { if (active) setOpenedArticle(article) })
      .catch(cause => { if (active) setError((cause as Error).message) })
    return () => { active = false }
  }, [articleId])

  useEffect(() => {
    if (!canManage) return
    api<Department[]>('/admin/employees/departments').then(setDepartments).catch(e => setError((e as Error).message))
    api<GrantEmployee[]>('/admin/employees/grant-directory').then(setGrantEmployees).catch(e => setError((e as Error).message))
  }, [canManage])

  function subdepartments(id: number): Department[] {
    const result: Department[] = []
    const pending = [id]
    const visited = new Set([id])
    while (pending.length) {
      const parent = pending.shift()
      for (const row of departments.filter(department => department.parent_id === parent)) {
        if (visited.has(row.id)) continue
        visited.add(row.id)
        result.push(row); pending.push(row.id)
      }
    }
    return result
  }

  async function createFolder(title: string) {
    if (!title) return
    setError('')
    try {
      const folder = await api<Folder>('/admin/knowledge/folders', { method: 'POST', body: JSON.stringify({ title, description: newDescription.trim(), parent_id: folderId || null }) })
      await reload(); setFolderId(folder.id); setCreateForm(null); setNewTitle(''); setNewDescription('')
    } catch (e) { setError((e as Error).message) }
  }

  async function previewImport() {
    setError(''); setImportBusy(true)
    try { setImportPreview(await api('/admin/knowledge/catalog-import/preview')) }
    catch (e) { setError((e as Error).message) }
    finally { setImportBusy(false) }
  }

  async function runImport() {
    if (!importPreview || !await appConfirm(`Добавить ${importPreview.new_folders} папок и ${importPreview.new_articles} статей из каталога?`)) return
    setError(''); setImportBusy(true)
    try {
      await api('/admin/knowledge/catalog-import', { method: 'POST', body: JSON.stringify({ confirmed: true }) })
      setImportPreview(null); await reload()
    } catch (e) { setError((e as Error).message) }
    finally { setImportBusy(false) }
  }

  async function createArticle(title: string) {
    if (!folderId) { setError('Сначала создайте папку.'); return }
    setError('')
    try {
      const article = await api<Article>('/admin/knowledge/articles', { method: 'POST', body: JSON.stringify({ title, folder_id: folderId }) })
      await reload(); setArticleId(article.id); setCreateForm(null); setNewTitle('')
    } catch (e) { setError((e as Error).message) }
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = newTitle.trim()
    if (!title || !createForm || creating) return
    setCreating(true)
    try { if (createForm === 'folder') await createFolder(title); else await createArticle(title) }
    finally { setCreating(false) }
  }

  async function setFolderCover(file: File | null) {
    if (!selectedFolder || !file) return
    setCoverBusy(true); setError('')
    try {
      const body = new FormData(); body.append('kind', 'image'); body.append('file', file)
      const uploaded = await fetch(`${base}/admin/media/upload`, { method: 'POST', credentials: 'include', body })
      if (!uploaded.ok) throw new Error('Не удалось загрузить обложку. Используйте PNG, JPG или WebP до 10 МБ.')
      const asset = await uploaded.json() as { id: string }
      await api(`/admin/knowledge/folders/${selectedFolder.id}/cover`, {
        method: 'PUT', body: JSON.stringify({ asset_id: asset.id }),
      })
      await reload()
    } catch (cause) { setError((cause as Error).message) }
    finally { setCoverBusy(false) }
  }

  async function removeFolderCover() {
    if (!selectedFolder) return
    setCoverBusy(true); setError('')
    try {
      await api(`/admin/knowledge/folders/${selectedFolder.id}/cover`, {
        method: 'PUT', body: JSON.stringify({ asset_id: null }),
      })
      await reload()
    } catch (cause) { setError((cause as Error).message) }
    finally { setCoverBusy(false) }
  }

  async function saveArticle(article: Article, body: Record<string, unknown>) {
    setError('')
    try {
      const saved = await api<Article>(`/admin/knowledge/articles/${article.id}`, { method: 'PUT', body: JSON.stringify({ title: article.title, summary: article.summary, is_video: article.is_video, body, row_version: article.row_version }) })
      setOpenedArticle(saved)
      setCatalog(current => ({ ...current, articles: current.articles.map(row => row.id === saved.id ? saved : row) }))
    } catch (e) { setError((e as Error).message); throw e }
  }

  async function grantAccess() {
    const recipients = (Object.entries(grantSelections) as ['employee' | 'department' | 'subdepartment' | 'department_head', string[]][])
      .flatMap(([type, ids]) => ids.map(id => ({ type, id })))
    if (!grantTarget || !recipients.length || grantBusy) return
    if (!await appConfirm(`Открыть доступ: ${recipients.length} получателей?`)) return
    setError('')
    setGrantBusy(true)
    try {
      for (const { type, id } of recipients) {
        await api('/admin/knowledge/grants', { method: 'POST', body: JSON.stringify({ target_type: grantTarget.type, target_id: grantTarget.id, subject_type: type, subject_id: id }) })
        setGrantSelections(current => ({ ...current, [type]: current[type].filter(value => value !== id) }))
      }
      setExistingGrants(await api<{ id: string; subject_type: string; subject_id: string }[]>(`/admin/knowledge/grants?target_type=${grantTarget.type}&target_id=${grantTarget.id}`))
    } catch (e) { setError((e as Error).message) }
    finally { setGrantBusy(false) }
  }

  async function removeGrant(id: string) {
    if (!await appConfirm('Отозвать этот доступ?')) return
    setGrantBusy(true); setError('')
    try { await api(`/admin/knowledge/grants/${id}`, { method: 'DELETE' }); setExistingGrants(rows => rows.filter(row => row.id !== id)) }
    catch (cause) { setError((cause as Error).message) }
    finally { setGrantBusy(false) }
  }

  function toggleGrantSelection(type: 'employee' | 'department' | 'subdepartment' | 'department_head', id: string) {
    setGrantSelections(current => ({ ...current,
      [type]: current[type].includes(id) ? current[type].filter(value => value !== id) : [...current[type], id],
    }))
  }

  async function moveSelected() {
    if (!moveTarget || !movePreview || (moveTarget.type === 'article' && !destinationId)) return
    if (!await appConfirm(`Переместить? Доступ появится у ${movePreview.gained.length} и пропадёт у ${movePreview.lost.length} сотрудников.`)) return
    setError('')
    try {
      if (moveTarget.type === 'article') {
        await api(`/admin/knowledge/articles/${moveTarget.id}/folder`, { method: 'PUT',
          body: JSON.stringify({ folder_id: destinationId, title: moveTitle.trim(), confirmed: true }) })
        setFolderId(destinationId)
      } else {
        await api(`/admin/knowledge/folders/${moveTarget.id}/parent`, { method: 'PUT',
          body: JSON.stringify({ parent_id: destinationId || null, title: moveTitle.trim(), confirmed: true }) })
      }
      setMoveTarget(null); setMovePreview(null); await reload()
    } catch (e) { setError((e as Error).message) }
  }

  async function previewSelectedMove() {
    if (!moveTarget || (moveTarget.type === 'article' && !destinationId)) return
    setError('')
    try {
      setMovePreview(await api<MovePreview>('/admin/knowledge/move-preview', {
        method: 'POST', body: JSON.stringify({ target_type: moveTarget.type,
          target_id: moveTarget.id, destination_id: destinationId || null, title: moveTitle.trim() }),
      }))
    } catch (e) { setMovePreview(null); setError((e as Error).message) }
  }

  function beginCopy(target: { type: 'folder' | 'article'; id: string }) {
    const folder = catalog.folders.find(row => row.id === target.id)
    const article = catalog.articles.find(row => row.id === target.id)
    setCopyTarget(target)
    setCopyTitle(`Копия — ${folder?.title ?? article?.title ?? ''}`.slice(0, 240))
    setCopyDestinationId(target.type === 'folder' ? folder?.parent_id ?? '' : article?.folder_id ?? '')
    setCopyFolderSearch('')
    setCopyPreview(null)
    setContextObject(null)
  }

  async function previewSelectedCopy() {
    if (!copyTarget || !copyTitle.trim() || (copyTarget.type === 'article' && !copyDestinationId)) return
    setCopyBusy(true); setError('')
    try {
      setCopyPreview(await api<CopyPreview>('/admin/knowledge/copy-preview', { method: 'POST', body: JSON.stringify({
        target_type: copyTarget.type, target_id: copyTarget.id, destination_id: copyDestinationId || null, title: copyTitle.trim(),
      }) }))
    } catch (cause) { setCopyPreview(null); setError((cause as Error).message) }
    finally { setCopyBusy(false) }
  }

  async function confirmCopy() {
    if (!copyTarget || !copyPreview || copyBusy) return
    setCopyBusy(true); setError('')
    try {
      const copied = await api<{ id: string }>('/admin/knowledge/copy', { method: 'POST', body: JSON.stringify({
        target_type: copyTarget.type, target_id: copyTarget.id, destination_id: copyDestinationId || null,
        title: copyTitle.trim(), confirmed: true,
      }) })
      await reload()
      setCopyTarget(null); setCopyPreview(null)
      setFolderId(copyDestinationId)
      setSelectedObjects([`${copyTarget.type}:${copied.id}`])
    } catch (cause) { setError((cause as Error).message); setCopyPreview(null) }
    finally { setCopyBusy(false) }
  }

  async function beginTrash(target: { type: 'folder' | 'article'; id: string }) {
    setContextObject(null); setTrashTarget(target); setTrashPreview(null); setTrashBusy(true); setError('')
    try {
      setTrashPreview(await api<TrashPreview>('/admin/knowledge/trash-preview', { method: 'POST', body: JSON.stringify({
        target_type: target.type, target_id: target.id,
      }) }))
    } catch (cause) { setTrashTarget(null); setError((cause as Error).message) }
    finally { setTrashBusy(false) }
  }

  async function confirmTrash() {
    if (!trashTarget || !trashPreview || trashBusy) return
    setTrashBusy(true); setError('')
    try {
      await api('/admin/knowledge/trash', { method: 'POST', body: JSON.stringify({
        target_type: trashTarget.type, target_id: trashTarget.id, confirmed: true,
      }) })
      setTrashTarget(null); setTrashPreview(null); setSelectedObjects([])
      await reload()
    } catch (cause) { setError((cause as Error).message) }
    finally { setTrashBusy(false) }
  }

  async function openTrash() {
    setError('')
    try { setTrashCatalog(await api<TrashCatalog>('/admin/knowledge/trash')) }
    catch (cause) { setError((cause as Error).message) }
  }

  function chooseRestore(target: { type: 'folder' | 'article'; id: string }) {
    const item = target.type === 'folder' ? trashCatalog?.folders.find(row => row.id === target.id) : trashCatalog?.articles.find(row => row.id === target.id)
    if (!item) return
    setRestoreTarget(target); setRestoreTitle(item.title)
    setRestoreDestinationId(target.type === 'folder' ? (item as Folder).parent_id ?? '' : (item as Article).folder_id ?? '')
  }

  async function confirmRestore() {
    if (!restoreTarget || !restoreTitle.trim()) return
    setTrashBusy(true); setError('')
    try {
      await api('/admin/knowledge/restore', { method: 'POST', body: JSON.stringify({
        target_type: restoreTarget.type, target_id: restoreTarget.id, destination_id: restoreDestinationId || null,
        title: restoreTitle.trim(), confirmed: true,
      }) })
      setRestoreTarget(null)
      await reload()
      setTrashCatalog(await api<TrashCatalog>('/admin/knowledge/trash'))
    } catch (cause) { setError((cause as Error).message) }
    finally { setTrashBusy(false) }
  }

  function beginBulk(action: BulkAction, destination = '') {
    setBulkAction(action); setBulkDestinationId(destination); setBulkPreview(null); setError('')
  }

  function bulkPayload(action: BulkAction, confirmed: boolean) {
    return { action, items: selectedObjects.map(key => {
      const [target_type, target_id] = key.split(':')
      return { target_type, target_id }
    }), destination_id: bulkDestinationId || null, subject_type: subjectType,
      subject_id: subjectId.trim() || null, confirmed }
  }

  async function previewBulk() {
    if (!bulkAction) return
    setBulkBusy(true); setError('')
    try { setBulkPreview(await api<BulkPreview>('/admin/knowledge/bulk-preview', {
      method: 'POST', body: JSON.stringify(bulkPayload(bulkAction, false)),
    })) } catch (cause) { setBulkPreview(null); setError((cause as Error).message) }
    finally { setBulkBusy(false) }
  }

  async function confirmBulk() {
    if (!bulkAction || !bulkPreview) return
    setBulkBusy(true); setError('')
    try {
      await api('/admin/knowledge/bulk', { method: 'POST', body: JSON.stringify(bulkPayload(bulkAction, true)) })
      setBulkAction(null); setBulkPreview(null); setSelectedObjects([])
      await reload()
    } catch (cause) { setBulkPreview(null); setError((cause as Error).message) }
    finally { setBulkBusy(false) }
  }

  const folderMap = new Map(catalog.folders.map(folder => [folder.id, folder]))
  const folderPath: Folder[] = []
  let pathCursor = folderId
  while (pathCursor && folderMap.has(pathCursor) && folderPath.length < 30) {
    const folder = folderMap.get(pathCursor)!
    folderPath.unshift(folder)
    pathCursor = folder.parent_id ?? ''
  }
  const query = search.trim().toLocaleLowerCase('ru-RU')
  const visibleObjects = [
    ...catalog.folders.filter(folder => viewMode === 'list' && (searchAll && query ? true : (folder.parent_id ?? '') === folderId) &&
      (!query || folder.title.toLocaleLowerCase('ru-RU').includes(query))).map(folder => ({ type: 'folder' as const, id: folder.id, title: folder.title, folder })),
    ...catalog.articles.filter(article => (viewMode !== 'video' || article.is_video) && (viewMode === 'video' ? !folderId || searchAll && query || article.folder_id === folderId : viewMode !== 'list' || searchAll && query ? true : (article.folder_id ?? '') === folderId) &&
      (!query || `${article.title} ${article.summary}`.toLocaleLowerCase('ru-RU').includes(query))).map(article => ({ type: 'article' as const, id: article.id, title: article.title, article })),
  ].sort((left, right) => left.type === right.type ? left.type === 'folder' && right.type === 'folder'
    ? (left.folder.sort_order ?? 0) - (right.folder.sort_order ?? 0) || left.title.localeCompare(right.title, 'ru-RU')
    : left.title.localeCompare(right.title, 'ru-RU') : left.type === 'folder' ? -1 : 1)
  const visibleKeys = visibleObjects.map(item => `${item.type}:${item.id}`)

  async function enterFolder(id: string) {
    if (articleDirty && !await appConfirm('Есть несохранённые изменения. Покинуть статью?')) return
    if (!articleId) folderScrollPositions.current.set(folderId, window.scrollY)
    nextScrollPosition.current = folderScrollPositions.current.get(id) ?? 0
    setArticleDirty(false); setArticleId(''); setShowRevisions(false); setFolderId(id); setSelectedObjects([]); lastSelected.current = null; setSearch(''); setBackgroundMenu(null)
  }

  function selectObject(type: 'folder' | 'article', id: string, event: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) {
    const key = `${type}:${id}`
    if (event.shiftKey && lastSelected.current) {
      const start = visibleKeys.indexOf(lastSelected.current), end = visibleKeys.indexOf(key)
      if (start >= 0 && end >= 0) setSelectedObjects(visibleKeys.slice(Math.min(start, end), Math.max(start, end) + 1))
    } else if (event.ctrlKey || event.metaKey) setSelectedObjects(current => current.includes(key) ? current.filter(value => value !== key) : [...current, key])
    else setSelectedObjects([key])
    if (!event.shiftKey || !lastSelected.current) lastSelected.current = key
  }

  function openObject(type: 'folder' | 'article', id: string) {
    if (type === 'folder') enterFolder(id)
    else { folderScrollPositions.current.set(folderId, window.scrollY); nextScrollPosition.current = 0; setArticleDirty(false); setArticleId(id); setShowRevisions(false); setSelectedObjects([]) }
  }

  function returnToFolder() {
    nextScrollPosition.current = folderScrollPositions.current.get(folderId) ?? 0
    setArticleDirty(false); setArticleId('')
  }

  function openMove(target: { type: 'folder' | 'article'; id: string }, destination = '') {
    const title = target.type === 'folder' ? folderMap.get(target.id)?.title : catalog.articles.find(article => article.id === target.id)?.title
    setContextObject(null); setError(''); setMoveTarget(target); setMoveTitle(title ?? ''); setDestinationId(destination)
    setMoveBrowseFolderId(destination); setMoveFolderSearch(''); setMovePreview(null)
  }

  async function prepareMove(target: { type: 'folder' | 'article'; id: string }, destination: string) {
    if (target.type === 'folder' && target.id === destination) { setError('Нельзя переместить папку в саму себя.'); return }
    openMove(target, destination)
    const title = target.type === 'folder' ? folderMap.get(target.id)?.title : catalog.articles.find(article => article.id === target.id)?.title
    try {
      const preview = await api<MovePreview>('/admin/knowledge/move-preview', { method: 'POST',
        body: JSON.stringify({ target_type: target.type, target_id: target.id, destination_id: destination || null, title }) })
      setMovePreview(preview)
    } catch (cause) { setError((cause as Error).message) }
  }

  function dropInto(event: React.DragEvent, destination: string) {
    if (!canManage || !dragging.current || dragging.current.type === 'article' && !destination) return
    event.preventDefault(); event.stopPropagation()
    if (dragging.current.keys.length > 1) {
      setSelectedObjects(dragging.current.keys)
      beginBulk('move', destination)
    } else void prepareMove(dragging.current, destination)
    dragging.current = null; setDragOverFolder(null)
  }

  async function reorderFolder(sourceId: string, targetId: string, side: 'before' | 'after') {
    const source = folderMap.get(sourceId)
    const target = folderMap.get(targetId)
    if (!source || !target || source.parent_id !== target.parent_id || sourceId === targetId) return
    const siblings = catalog.folders.filter(folder => folder.parent_id === source.parent_id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.title.localeCompare(b.title, 'ru-RU'))
    const ids = siblings.map(folder => folder.id).filter(id => id !== sourceId)
    ids.splice(ids.indexOf(targetId) + (side === 'after' ? 1 : 0), 0, sourceId)
    try {
      const result = await api<{ folders: Folder[] }>('/admin/knowledge/folders/order', { method: 'PUT', body: JSON.stringify({ parent_id: source.parent_id, folder_ids: ids }) })
      const updated = new Map(result.folders.map(folder => [folder.id, folder]))
      setCatalog(current => ({ ...current, folders: current.folders.map(folder => updated.get(folder.id) ?? folder) }))
    } catch (cause) { setError((cause as Error).message) }
  }

  function moveDialog() {
    if (!moveTarget) return null
    const movingFolder = folderMap.get(moveTarget.id)
    const movingArticle = catalog.articles.find(article => article.id === moveTarget.id)
    const title = movingFolder?.title ?? movingArticle?.title ?? 'объект'
    const currentLocation = moveTarget.type === 'folder' ? movingFolder?.parent_id ?? '' : movingArticle?.folder_id ?? ''
    const browsing = folderMap.get(moveBrowseFolderId)
    const browsePath: Folder[] = []
    let cursor = moveBrowseFolderId
    while (cursor && folderMap.has(cursor) && browsePath.length < 30) { const folder = folderMap.get(cursor)!; browsePath.unshift(folder); cursor = folder.parent_id ?? '' }
    const isOwnBranch = (candidate: Folder) => {
      if (moveTarget.type !== 'folder') return false
      let current: Folder | undefined = candidate
      while (current) { if (current.id === moveTarget.id) return true; current = current.parent_id ? folderMap.get(current.parent_id) : undefined }
      return false
    }
    const matches = moveFolderSearch.trim().toLocaleLowerCase('ru-RU')
    const folders = catalog.folders.filter(folder => matches ? folder.title.toLocaleLowerCase('ru-RU').includes(matches) : (folder.parent_id ?? '') === moveBrowseFolderId)
      .sort((a, b) => a.title.localeCompare(b.title, 'ru-RU'))
    return <div className="knowledge-move-overlay" role="presentation"><section className="knowledge-move-dialog knowledge-relocate-dialog" role="dialog" aria-modal="true" aria-label={`Перемещение объекта ${title}`}>
      <div className="knowledge-relocate-heading"><span className="knowledge-relocate-icon"><Folder size={23} aria-hidden="true" /></span><div><h2>Переместить «{title}»</h2><p>Сейчас: {currentLocation ? folderMap.get(currentLocation)?.title ?? 'Папка' : 'База знаний'}</p></div></div>
      <label className="knowledge-relocate-title">Название после перемещения<input aria-label="Название после перемещения" value={moveTitle} maxLength={240} onChange={event => { setMoveTitle(event.target.value); setMovePreview(null); setError('') }} /></label>
      {error && <p role="alert" className="error">{error} Можно изменить название выше или выбрать другую папку.</p>}
      <div className="knowledge-relocate-picker"><div className="knowledge-relocate-picker-head"><strong>Выберите новую папку</strong><span>{catalog.folders.length} папок</span></div>
      <div className="knowledge-relocate-search"><Search size={18} aria-hidden="true" /><input aria-label="Найти папку для перемещения" placeholder="Поиск папки" value={moveFolderSearch} onChange={event => setMoveFolderSearch(event.target.value)} /></div>
      <nav className="knowledge-breadcrumbs knowledge-relocate-path" aria-label="Путь выбора папки"><button onClick={() => { setMoveBrowseFolderId(''); setMoveFolderSearch('') }}>База знаний</button>{browsePath.map(folder => <span key={folder.id}><ChevronRight size={14} aria-hidden="true" /><button onClick={() => { setMoveBrowseFolderId(folder.id); setMoveFolderSearch('') }}>{folder.title}</button></span>)}</nav>
      <div className="knowledge-move-list"><button type="button" className={destinationId === moveBrowseFolderId ? 'selected' : ''}
        disabled={moveTarget.type === 'article' && !moveBrowseFolderId || moveBrowseFolderId === moveTarget.id}
        onClick={() => { setDestinationId(moveBrowseFolderId); setMovePreview(null) }}>{moveBrowseFolderId ? `Выбрать папку «${browsing?.title ?? ''}»` : 'Выбрать корень Базы знаний'}</button>
        {folders.map(folder => <div key={folder.id} className="knowledge-move-folder"><button type="button" disabled={isOwnBranch(folder)} className={destinationId === folder.id ? 'selected' : ''}
          onClick={() => { setDestinationId(folder.id); setMovePreview(null) }} onDoubleClick={() => { setMoveBrowseFolderId(folder.id); setMoveFolderSearch('') }}><Folder size={17} aria-hidden="true" /> {folder.title}</button>
          <button type="button" disabled={isOwnBranch(folder)} onClick={() => { setMoveBrowseFolderId(folder.id); setMoveFolderSearch('') }} aria-label={`Открыть папку ${folder.title}`}><ChevronRight size={17} aria-hidden="true" /></button></div>)}
        {folders.length === 0 && <p>{matches ? 'Папки по запросу не найдены.' : 'Вложенных папок нет.'}</p>}</div></div>
      <div className="knowledge-relocate-selection"><span>Место назначения</span><strong><Folder size={16} aria-hidden="true" />{destinationId ? folderMap.get(destinationId)?.title ?? 'Папка' : 'База знаний'}</strong></div>
      {movePreview && <div className="knowledge-move-preview"><p>Затронутых статей: {movePreview.affected_article_count}. Доступ появится у {movePreview.gained.length}, пропадёт у {movePreview.lost.length} сотрудников.</p></div>}
      <div className="review-actions"><button onClick={() => { setMoveTarget(null); setMovePreview(null); setError('') }}>Отмена</button><button disabled={!moveTitle.trim() || moveTarget.type === 'article' && !destinationId || destinationId === moveTarget.id} onClick={() => void previewSelectedMove()}>Проверить доступ</button>
        <button className="primary" disabled={!movePreview || !moveTitle.trim() || destinationId === moveTarget.id} onClick={() => void moveSelected()}>Переместить</button></div>
    </section></div>
  }

  function copyDialog() {
    if (!copyTarget) return null
    const folders = catalog.folders.filter(folder => folder.title.toLocaleLowerCase('ru-RU').includes(copyFolderSearch.trim().toLocaleLowerCase('ru-RU')))
      .sort((left, right) => left.title.localeCompare(right.title, 'ru-RU'))
    return <div className="knowledge-move-overlay" role="presentation"><section className="knowledge-move-dialog knowledge-copy-dialog" role="dialog" aria-modal="true" aria-label="Копирование объекта">
      <h2>Копировать {copyTarget.type === 'folder' ? 'папку' : 'статью'}</h2>
      <p>Копия получит новое имя и сохранённое содержимое. История редакций, назначения и отдельные права не копируются.</p>
      <label>Название копии<input autoFocus maxLength={240} value={copyTitle} onChange={event => { setCopyTitle(event.target.value); setCopyPreview(null) }} /></label>
      <label>Расположение<input aria-label="Найти папку для копии" placeholder="Найти папку" value={copyFolderSearch} onChange={event => setCopyFolderSearch(event.target.value)} /></label>
      <div className="knowledge-move-list"><button type="button" className={!copyDestinationId ? 'selected' : ''} disabled={copyTarget.type === 'article'} onClick={() => { setCopyDestinationId(''); setCopyPreview(null) }}>База знаний · корень</button>
        {folders.map(folder => <button key={folder.id} type="button" className={copyDestinationId === folder.id ? 'selected' : ''} onClick={() => { setCopyDestinationId(folder.id); setCopyPreview(null) }}>📁 {folder.title}</button>)}</div>
      <p>Выбрано: {copyDestinationId ? folderMap.get(copyDestinationId)?.title ?? 'Папка' : 'База знаний'}</p>
      {copyPreview && <div className="knowledge-move-preview" role="status"><p>Будет создано: {copyPreview.folder_count} папок и {copyPreview.article_count} статей. {copyPreview.access}</p></div>}
      <div className="review-actions"><button onClick={() => { setCopyTarget(null); setCopyPreview(null) }}>Отмена</button><button disabled={copyBusy || !copyTitle.trim() || copyTarget.type === 'article' && !copyDestinationId} onClick={() => void previewSelectedCopy()}>Проверить состав</button>
        <button className="primary" disabled={copyBusy || !copyPreview} onClick={() => void confirmCopy()}>Создать копию</button></div>
    </section></div>
  }

  function trashDialog() {
    if (!trashTarget) return null
    return <div className="knowledge-move-overlay" role="presentation"><section className="knowledge-move-dialog knowledge-trash-dialog" role="dialog" aria-modal="true" aria-label="Перемещение в Корзину">
      <h2>В Корзину — {trashPreview?.title ?? 'объект'}</h2>
      {trashPreview ? <><p>Будет скрыто из Базы знаний: {trashPreview.folder_count} папок и {trashPreview.article_count} статей.</p><p>{trashPreview.message}</p></> : <p>Проверяем состав…</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="review-actions"><button onClick={() => { setTrashTarget(null); setTrashPreview(null) }}>Отмена</button><button className="primary" disabled={trashBusy || !trashPreview} onClick={() => void confirmTrash()}>Переместить в Корзину</button></div>
    </section></div>
  }

  function trashCatalogDialog() {
    if (!trashCatalog) return null
    const items = [
      ...trashCatalog.folders.map(item => ({ type: 'folder' as const, id: item.id, title: item.title, deleted_at: item.deleted_at })),
      ...trashCatalog.articles.map(item => ({ type: 'article' as const, id: item.id, title: item.title, deleted_at: item.deleted_at })),
    ].sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
    return <div className="knowledge-move-overlay" role="presentation"><section className="knowledge-move-dialog knowledge-trash-list" role="dialog" aria-modal="true" aria-label="Корзина Базы знаний">
      <h2>Корзина Базы знаний</h2><p>Восстановление вернёт объект и его историю. Выберите новое имя или папку, если прежнее расположение занято.</p>
      {!restoreTarget ? <div className="knowledge-move-list">{items.map(item => <button key={`${item.type}:${item.id}`} type="button" onClick={() => chooseRestore(item)}>{item.type === 'folder' ? '📁' : '▤'} {item.title} · {new Date(item.deleted_at).toLocaleString('ru-RU')}</button>)}{items.length === 0 && <p>Корзина пуста.</p>}</div>
      : <div className="knowledge-restore-form"><label>Название<input value={restoreTitle} maxLength={240} onChange={event => setRestoreTitle(event.target.value)} /></label><label>Куда восстановить<GlassSelect value={restoreDestinationId} onChange={event => setRestoreDestinationId(event.target.value)}>{restoreTarget.type === 'folder' && <option value="">Корень Базы знаний</option>}{catalog.folders.map(folder => <option key={folder.id} value={folder.id}>{folder.title}</option>)}</GlassSelect></label><p>Если прежнее имя или место занято, выберите другое и повторите восстановление.</p>{error && <p role="alert" className="error">{error}</p>}<div className="review-actions"><BackButton label="Назад" onClick={() => { setRestoreTarget(null); setError('') }} /><button className="primary" disabled={trashBusy || !restoreTitle.trim() || restoreTarget.type === 'article' && !restoreDestinationId} onClick={() => void confirmRestore()}>Восстановить</button></div></div>}
      <div className="review-actions"><button onClick={() => { setTrashCatalog(null); setRestoreTarget(null); setError('') }}>Закрыть</button></div>
    </section></div>
  }

  function bulkDialog() {
    if (!bulkAction) return null
    const labels: Record<BulkAction, string> = { move: 'Переместить', copy: 'Копировать', trash: 'В Корзину', grant: 'Настроить доступ' }
    const needsDestination = bulkAction === 'move' || bulkAction === 'copy'
    const hasArticle = selectedObjects.some(key => key.startsWith('article:'))
    return <div className="knowledge-move-overlay" role="presentation"><section className="knowledge-move-dialog knowledge-bulk-dialog" role="dialog" aria-modal="true" aria-label="Массовое действие">
      <h2>{labels[bulkAction]} · {selectedObjects.length} объектов</h2>
      <p>Операция применяется ко всем выбранным объектам целиком. При ошибке изменения не сохраняются.</p>
      {needsDestination && <label>Папка назначения<GlassSelect aria-label="Папка назначения" value={bulkDestinationId} onChange={event => { setBulkDestinationId(event.target.value); setBulkPreview(null) }}><option value="" disabled={hasArticle}>Корень Базы знаний</option>{catalog.folders.map(folder => <option key={folder.id} value={folder.id}>{folder.title}</option>)}</GlassSelect></label>}
      {bulkAction === 'grant' && <><GrantSelect label="Кому открыть" value={subjectType} onChange={value => { setSubjectType(value as typeof subjectType); setSubjectId(''); setBulkPreview(null) }} options={[{ value: 'employee', label: 'Сотруднику' }, { value: 'department', label: 'Только сотрудникам отдела' }, { value: 'subdepartment', label: 'Отделу и всем подотделам' }]} />{subjectType === 'employee' ? <GrantSelect label="Сотрудник" value={subjectId} onChange={value => { setSubjectId(value); setBulkPreview(null) }} searchable options={grantEmployees.map(person => ({ value: String(person.bitrix_id), label: person.name, extra: <EmployeeAvatar person={person} /> }))} /> : <GrantSelect label="Подразделение" value={subjectId} onChange={value => { setSubjectId(value); setBulkPreview(null) }} searchable options={departments.map(department => { const members = grantEmployees.filter(person => person.department_ids.includes(department.id)); const children = subdepartments(department.id); return { value: String(department.id), label: department.title, extra: subjectType === 'department' ? <span className="grant-department-avatars" aria-label={`Сотрудников: ${members.length}`}>{members.slice(0, 10).map(person => <EmployeeAvatar key={person.bitrix_id} person={person} />)}{members.length > 10 && <span className="grant-avatar grant-overflow">+{members.length - 10}</span>}</span> : <span className="grant-subdepartments">{children.slice(0, 5).map(child => <span className="grant-subdept-chip" key={child.id}>{child.title}</span>)}{children.length > 5 && <span className="grant-subdept-more" tabIndex={0}>…<span className="grant-subdept-tooltip" role="tooltip">{children.map(child => child.title).join(' · ')}</span></span>}</span> } })} />}</>}
      {bulkPreview && <div className="knowledge-move-preview" role="status"><p>Подтверждение: {bulkPreview.item_count} объектов; затронуто {bulkPreview.folder_count} папок и {bulkPreview.article_count} статей. {bulkAction === 'move' && `Доступ появится у ${bulkPreview.gained.length}, пропадёт у ${bulkPreview.lost.length} сотрудников.`}</p></div>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="review-actions"><button onClick={() => { setBulkAction(null); setBulkPreview(null) }}>Отмена</button><button disabled={bulkBusy || needsDestination && hasArticle && !bulkDestinationId || bulkAction === 'grant' && !subjectId.trim()} onClick={() => void previewBulk()}>Проверить</button><button className="primary" disabled={bulkBusy || !bulkPreview} onClick={() => void confirmBulk()}>{labels[bulkAction]}</button></div>
    </section></div>
  }

  function explorer() {
    return <div className={`knowledge-explorer ${mode === 'user' ? 'user' : ''} ${!canManage ? 'no-management' : ''}`} tabIndex={0} onContextMenu={event => {
      if (!canManage || selected || (event.target as HTMLElement).closest('.knowledge-object,button,input,textarea,select')) return
      event.preventDefault(); setContextObject(null)
      setBackgroundMenu({ x: Math.max(12, Math.min(event.clientX, window.innerWidth - 210)), y: Math.max(12, Math.min(event.clientY, window.innerHeight - 110)) })
    }} onKeyDown={event => {
      if (event.target === event.currentTarget && event.shiftKey && event.key === 'F10' && canManage && !selected) {
        event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect()
        setBackgroundMenu({ x: Math.min(bounds.left + 24, window.innerWidth - 210), y: Math.min(bounds.top + 48, window.innerHeight - 110) })
      }
      if (mode === 'admin' && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' &&
        !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault(); setSelectedObjects(visibleKeys)
      }
    }}>
      {!selected && <><div className="knowledge-location">{folderId && <BackButton label="Назад" onClick={() => enterFolder(selectedFolder?.parent_id ?? '')} />}<nav className="knowledge-breadcrumbs" aria-label="Путь по Базе знаний">
        <button type="button" onClick={() => enterFolder('')} onDragOver={event => { if (canManage && dragging.current?.type === 'folder') event.preventDefault() }} onDrop={event => dropInto(event, '')}>База знаний</button>
        {folderPath.map(folder => <span key={folder.id}><ChevronRight size={16} aria-hidden="true" /><button type="button" onClick={() => enterFolder(folder.id)} onDragOver={event => { if (canManage && dragging.current) event.preventDefault() }} onDrop={event => dropInto(event, folder.id)}>{folder.title}</button></span>)}
      </nav><div className="knowledge-view-switch"><button className={viewMode === 'list' ? 'selected' : ''} onClick={() => setViewMode('list')}>Структура</button><button className={viewMode === 'flat' ? 'selected' : ''} onClick={() => { setViewMode('flat'); setPageOffset(0) }}>Список</button><button className={viewMode === 'video' ? 'selected' : ''} onClick={() => { setViewMode('video'); setPageOffset(0) }}>Видеотека</button></div></div>
      <div className="knowledge-explorer-title"><span className="knowledge-folder-symbol"><Folder size={28} fill="#f2c976" stroke="#d69b58" strokeWidth={1.4} aria-hidden="true" /></span><div><h1>{selectedFolder?.title ?? 'База знаний'}</h1><p>{selectedFolder ? `Папка · ${visibleObjects.length} объектов` : `Папки и статьи компании · ${visibleObjects.length} объектов`}</p></div></div></>}
      {selectedFolder && !selected && <div className="knowledge-folder-header">{selectedFolder.cover_asset_id &&
        <img src={`${base}/media/${selectedFolder.cover_asset_id}`} alt={`Обложка папки «${selectedFolder.title}»`} />}
        <div><h2>{selectedFolder.title}</h2>{selectedFolder.description && <p>{selectedFolder.description}</p>}{canManage &&
          <div className="review-actions"><input ref={coverInput} type="file" hidden accept=".png,.jpg,.jpeg,.webp" onChange={event => { void setFolderCover(event.target.files?.[0] || null); event.target.value = '' }} /></div>}</div></div>}
      {selected && showRevisions ? <Suspense fallback={<p role="status">Загружаем редакции…</p>}><RevisionPanel key={selected.id} article={selected} canPublish={canEdit} canWithdraw={canManage} initialRevisionId={selected.id === initialArticleId ? initialRevisionId : ''} onBack={() => setShowRevisions(false)} /></Suspense>
      : selected ? <ArticleView key={selected.id} article={selected} editable={canEdit} onSave={saveArticle} onDirtyChange={setArticleDirty} sourceMode={canEdit ? 'knowledge' : undefined} videoToggleHost={videoToggleHost} />
      : articleId ? <LearnerLoading label="Загружаем статью" />
      : <>{legacyLinkError && <p role="status" className="knowledge-link-notice">{legacyLinkError}</p>}<div className="knowledge-toolbar">
          {canManage && <div className="knowledge-create-actions"><details className="knowledge-create-menu"><summary className="primary"><Plus size={17} aria-hidden="true" /> Создать <ChevronDown size={15} aria-hidden="true" /></summary><div><button onClick={() => { setCreateForm('folder'); setNewTitle(''); setNewDescription('') }}>Новая папка</button>{canEdit && folderId && <button onClick={() => { setCreateForm('article'); setNewTitle('') }}>Новая статья</button>}</div></details>{selectedFolder && <button onClick={() => setGrantTarget({ type: 'folder', id: selectedFolder.id })}><Share2 size={18} aria-hidden="true" /> Поделиться</button>}<details className="knowledge-create-menu knowledge-more-menu"><summary>Ещё <ChevronDown size={15} aria-hidden="true" /></summary><div>{selectedObjects.length === 1 && <button onClick={() => { const [type, id] = selectedObjects[0].split(':') as ['folder' | 'article', string]; openMove({ type, id }) }}>Переместить выбранное</button>}<button onClick={() => void openTrash()}>Корзина</button><button disabled={importBusy} onClick={previewImport}>Импорт из каталога</button>{selectedFolder && <><button disabled={coverBusy} onClick={() => coverInput.current?.click()}>{selectedFolder.cover_asset_id ? 'Заменить обложку' : 'Добавить обложку'}</button>{selectedFolder.cover_asset_id && <button disabled={coverBusy} onClick={() => void removeFolderCover()}>Убрать обложку</button>}</>}</div></details></div>}
          <div className="knowledge-search"><Search size={18} aria-hidden="true" /><input data-onboarding="knowledge-search-input" aria-label="Поиск в Базе знаний" placeholder={searchAll ? 'Поиск по всей базе' : 'Поиск в папке'} value={search} onChange={event => setSearch(event.target.value)} />
          <button type="button" data-onboarding="knowledge-search-scope" aria-pressed={searchAll} onClick={() => setSearchAll(value => !value)} title={searchAll ? 'Искать только в текущей папке' : 'Искать во всей Базе знаний'}><Filter size={16} aria-hidden="true" /> {searchAll ? 'Вся база' : 'Эта папка'}</button></div>
        </div>
        {mode === 'admin' && canManage && selectedObjects.length > 1 && <div className="knowledge-selection" role="status">Выбрано: {selectedObjects.length}.<div className="knowledge-bulk-actions"><button onClick={() => beginBulk('move')}>Переместить выбранное</button><button onClick={() => beginBulk('copy')}>Копировать выбранное</button><button onClick={() => beginBulk('grant')}>Настроить доступ</button><button onClick={() => beginBulk('trash')}>В Корзину</button></div></div>}
        {viewMode === 'video' ? <div className="knowledge-video-grid">{visibleObjects.filter(item => item.type === 'article').flatMap(item => (item.article.video_asset_ids || []).map((assetId, index) => <VideoCard key={`${item.id}:${assetId}`} assetId={assetId} title={`${item.title}${(item.article.video_asset_ids || []).length > 1 ? ` · Видео ${index + 1}` : ''}`} summary={item.article.summary} folder={catalog.folders.find(folder => folder.id === item.article.folder_id)?.title || ''} onOpen={() => openObject('article', item.id)} onPlay={info => setPlayingVideo({ ...info, title: item.title })} onManageAccess={canManage ? () => setGrantTarget({ type: 'article', id: item.id }) : undefined} />))}{!pageLoading && visibleObjects.filter(item => item.type === 'article').length === 0 && <div className="empty">Доступных видео пока нет.</div>}</div> : <div key={`${folderId}:${viewMode}`} className="knowledge-objects list" onDragOver={event => { if (canManage && dragging.current && folderId) event.preventDefault() }}
          onDrop={event => { if (folderId) dropInto(event, folderId) }}>
          {<div className="knowledge-object-head"><span>{mode === 'admin' && <button type="button" className="knowledge-select-all" aria-label="Выбрать все видимые объекты" onClick={() => setSelectedObjects(selectedObjects.length === visibleObjects.length ? [] : visibleKeys)}><span aria-hidden="true">{selectedObjects.length === visibleObjects.length && visibleObjects.length ? '✓' : ''}</span></button>}Название</span><span>Тип</span><span>Изменено</span>{canManage && <><span>Статус</span><span>Действия</span></>}</div>}
          {visibleObjects.map(item => <div key={`${item.type}:${item.id}`} className={`knowledge-object ${selectedObjects.includes(`${item.type}:${item.id}`) ? 'selected' : ''} ${dragOverFolder === item.id ? 'drop-target' : ''} ${reorderTarget?.id === item.id ? `reorder-${reorderTarget.side}` : ''}`}
            role="button" tabIndex={0} data-knowledge-type={item.type} data-onboarding={item.type === 'article' && item.title === 'Инструкция Монтажника и Бригадира' ? 'knowledge-target-article' : undefined} aria-pressed={mode === 'admin' ? selectedObjects.includes(`${item.type}:${item.id}`) : undefined} aria-label={`${item.type === 'folder' ? 'Папка' : 'Статья'} ${item.title}`}
            draggable={canManage} onDragStart={event => { const key = `${item.type}:${item.id}`; const keys = selectedObjects.includes(key) ? selectedObjects : [key]; dragging.current = { type: item.type, id: item.id, keys }; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', keys.join('\n')); if (keys.length > 1) event.dataTransfer.setData('text/rtm-count', String(keys.length)) }}
            onDragEnd={() => { dragging.current = null; setDragOverFolder(null); setReorderTarget(null) }}
            onDragOver={event => { if (!canManage || !dragging.current || item.type !== 'folder' || dragging.current.id === item.id) return; event.preventDefault(); event.stopPropagation(); const source = folderMap.get(dragging.current.id); const sameLevel = dragging.current.type === 'folder' && dragging.current.keys.length === 1 && source?.parent_id === item.folder.parent_id; const box = event.currentTarget.getBoundingClientRect(); const ratio = (event.clientY - box.top) / box.height; if (sameLevel && (ratio < .3 || ratio > .7)) { setReorderTarget({ id: item.id, side: ratio < .3 ? 'before' : 'after' }); setDragOverFolder(null) } else { setDragOverFolder(item.id); setReorderTarget(null) } }}
            onDragLeave={() => { if (dragOverFolder === item.id) setDragOverFolder(null); if (reorderTarget?.id === item.id) setReorderTarget(null) }}
            onDrop={event => { if (item.type !== 'folder' || !dragging.current) return; if (reorderTarget?.id === item.id && dragging.current.type === 'folder') { event.preventDefault(); event.stopPropagation(); void reorderFolder(dragging.current.id, item.id, reorderTarget.side); dragging.current = null; setReorderTarget(null); setDragOverFolder(null) } else dropInto(event, item.id) }}
            onClick={event => mode === 'admin' ? selectObject(item.type, item.id, event) : openObject(item.type, item.id)} onDoubleClick={() => { if (mode === 'admin') openObject(item.type, item.id) }}
            onContextMenu={event => { if (!canManage) return; event.preventDefault(); setBackgroundMenu(null); setSelectedObjects([`${item.type}:${item.id}`]); setContextMenuPosition({ left: Math.max(12, Math.min(event.clientX, window.innerWidth - 202)), top: event.clientY + 245 > window.innerHeight ? Math.max(12, event.clientY - 245) : event.clientY }); setContextObject({ type: item.type, id: item.id }) }}
            onKeyDown={event => {
              if (event.key === 'Enter') { event.preventDefault(); openObject(item.type, item.id) }
              if (event.key === ' ' || event.key === 'Spacebar') { event.preventDefault(); if (mode === 'admin') selectObject(item.type, item.id, event); else openObject(item.type, item.id) }
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                const position = visibleKeys.indexOf(`${item.type}:${item.id}`)
                const nextKey = visibleKeys[position + (event.key === 'ArrowDown' ? 1 : -1)]
                if (nextKey) {
                  const next = event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('.knowledge-object')[position + (event.key === 'ArrowDown' ? 1 : -1)]
                  next?.focus()
                  if (event.shiftKey && !lastSelected.current) lastSelected.current = `${item.type}:${item.id}`
                  const [nextType, nextId] = nextKey.split(':') as ['folder' | 'article', string]
                  if (mode === 'admin') selectObject(nextType, nextId, event)
                }
              }
              if (event.key === 'F10' && event.shiftKey && canManage) { event.preventDefault(); const rect = event.currentTarget.getBoundingClientRect(); setContextMenuPosition({ left: Math.max(12, Math.min(rect.right - 190, window.innerWidth - 202)), top: rect.bottom + 245 > window.innerHeight ? Math.max(12, rect.top - 245) : rect.bottom + 6 }); setContextObject({ type: item.type, id: item.id }) }
            }}>
            <span className="knowledge-object-title">{mode === 'admin' && <span className="knowledge-row-check" aria-hidden="true">{selectedObjects.includes(`${item.type}:${item.id}`) ? '✓' : ''}</span>}<span className={item.type === 'article' ? item.article.is_video ? 'knowledge-video-icon' : 'knowledge-article-icon' : 'knowledge-folder-icon'} aria-hidden="true">{item.type === 'folder' ? <Folder size={21} fill="#f2c976" stroke="#d69b58" strokeWidth={1.4} /> : item.article.is_video ? <PlaySquare size={20} strokeWidth={1.8} /> : <FileText size={20} strokeWidth={1.8} />}</span><b>{item.title}</b>{item.type === 'article' && mode === 'admin' && <button type="button" className="knowledge-revision-count" onClick={event => { event.stopPropagation(); setArticleId(item.id); setShowRevisions(true); setContextObject(null) }} aria-label={`История редакций статьи «${item.title}»: ${item.article.revision_count ?? 0}`}>{item.article.revision_count ?? 0} ред.</button>}</span>
            <span>{item.type === 'folder' ? 'Папка' : item.article.is_video ? 'Видео' : 'Статья'}</span><span>{item.type === 'article' && item.article.updated_at ? new Date(item.article.updated_at).toLocaleDateString('ru-RU') : '—'}</span>{canManage && <span className={`knowledge-workflow status-${item.type === 'folder' ? item.folder.workflow_status ?? 'active' : item.article.workflow_status ?? 'active'}`} onClick={event => event.stopPropagation()}><GrantSelect label="Статус" value={item.type === 'folder' ? item.folder.workflow_status ?? 'active' : item.article.workflow_status ?? 'active'} options={workflowStatuses} onChange={status => { void changeWorkflowStatus(item.type, item.id, status) }} /></span>}
            {canManage && <div className="knowledge-object-actions"><button type="button" onClick={event => { event.stopPropagation(); setSelectedObjects([`${item.type}:${item.id}`]); const rect = event.currentTarget.getBoundingClientRect(); setContextMenuPosition({ left: Math.max(12, Math.min(rect.right - 190, window.innerWidth - 202)), top: rect.bottom + 245 > window.innerHeight ? Math.max(12, rect.top - 245) : rect.bottom + 6 }); setContextObject(contextObject?.id === item.id ? null : { type: item.type, id: item.id }) }} aria-label={`Действия: ${item.title}`} aria-expanded={contextObject?.id === item.id}>⋯</button>
              {canManage && contextObject?.id === item.id && contextObject.type === item.type && contextMenuPosition && createPortal(<div className="knowledge-object-menu knowledge-object-menu-portal" role="menu" style={contextMenuPosition} onClick={event => event.stopPropagation()}>
                <button role="menuitem" onClick={() => { openObject(item.type, item.id); setContextObject(null) }}>Открыть</button>
                <button role="menuitem" onClick={() => beginCopy({ type: item.type, id: item.id })}>Копировать</button>
                <button role="menuitem" onClick={() => openMove({ type: item.type, id: item.id })}>Переместить</button>
                <button role="menuitem" onClick={() => { setGrantTarget({ type: item.type, id: item.id }); setContextObject(null) }}>Настроить доступ</button>
                <button role="menuitem" onClick={() => void beginTrash({ type: item.type, id: item.id })}>В Корзину</button>
              </div>, document.body)}</div>}
          </div>)}
          {visibleObjects.length === 0 && !pageLoading && <div className="empty">{query ? 'По вашему запросу ничего не найдено.' : 'В этой папке пока нет материалов.'}</div>}
        </div>}{playingVideo && <VideoPlayer video={playingVideo} onClose={() => setPlayingVideo(null)} />}{(hasMoreArticles || pageLoading) && <div className="knowledge-page-control"><button type="button" disabled={pageLoading} onClick={() => setPageOffset(value => value + 60)}>{pageLoading ? 'Загружаем материалы…' : 'Показать ещё статьи'}</button></div>}{mode === 'admin' && viewMode !== 'video' && <p className="knowledge-help">Один щелчок или пробел выделяет, двойной щелчок или Enter открывает. Ctrl добавляет к выбору, Shift выбирает диапазон, Ctrl+A — все видимые объекты. {canManage && 'Удерживайте левую кнопку для перетаскивания.'}</p>}
        {canManage && backgroundMenu && <div ref={backgroundMenuRef} className="knowledge-object-menu knowledge-background-menu" role="menu" aria-label="Создать в текущей папке" style={{ left: backgroundMenu.x, top: backgroundMenu.y }}>
          <button role="menuitem" onClick={() => { setBackgroundMenu(null); setCreateForm('folder'); setNewTitle(''); setNewDescription('') }}>Создать папку</button>
          {canEdit && folderId && <button role="menuitem" onClick={() => { setBackgroundMenu(null); setCreateForm('article'); setNewTitle('') }}>Создать статью</button>}
        </div>}</>}
    </div>
  }

  return <>
    {selected && !showRevisions && <div className="knowledge-article-topbar"><BackButton label="Назад" onClick={async () => { if (articleDirty && !await appConfirm('Есть несохранённые изменения. Покинуть статью?')) return; returnToFolder() }} /><div className="knowledge-article-top-actions">{canEdit && <span ref={setVideoToggleHost} className="knowledge-video-toggle-host" />}{canManage && <button type="button" onClick={() => setGrantTarget({ type: 'article', id: selected.id })}>Открыть доступ к статье</button>}{mode === 'admin' && <button type="button" onClick={() => { if (articleDirty) { void appAlert('Сохраните изменения статьи перед переходом к истории редакций.'); return } setShowRevisions(true) }}>История редакций и кампании · {selected.revision_count ?? 0}</button>}</div></div>}
    {error && <div role="alert" className="error">{error}</div>}
    {createForm && <div className="knowledge-move-overlay knowledge-create-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !creating) setCreateForm(null) }}><form className="panel create-knowledge-form knowledge-create-dialog" role="dialog" aria-modal="true" aria-labelledby="knowledge-create-title" onSubmit={submitCreate}><h2 id="knowledge-create-title">{createForm === 'folder' ? 'Новая папка' : 'Новая статья'}</h2><label>{createForm === 'folder' ? 'Название папки' : 'Название статьи'}<input autoFocus required maxLength={255} value={newTitle} onChange={event => setNewTitle(event.target.value)} /></label>{createForm === 'folder' && <><label>Описание папки<textarea maxLength={20000} value={newDescription} onChange={event => setNewDescription(event.target.value)} /></label><p>{folderId ? 'Будет создана внутри выбранной папки.' : 'Будет создана в корне Базы знаний.'}</p></>}{error && <p className="error" role="alert">{error}</p>}<div className="review-actions"><button type="button" disabled={creating} onClick={() => setCreateForm(null)}>Отмена</button><button className="primary" type="submit" disabled={creating || !newTitle.trim()}>{creating ? 'Создаётся…' : 'Создать'}</button></div></form></div>}
    {importPreview && <div className="panel" aria-label="Предпросмотр импорта"><h2>Предпросмотр каталога</h2>{importPreview.already_imported && <p role="status">Однократный импорт завершён: {importPreview.imported_folders} папок и {importPreview.imported_articles} статей. Дальнейшие изменения выполняются в Базе знаний RTM.</p>}<p>В таблице: {importPreview.folders} папок и {importPreview.articles} статей. Новых: {importPreview.new_folders} папок и {importPreview.new_articles} статей.</p><p>Источники: {importPreview.google_documents ?? '—'} Google Документов, {importPreview.google_spreadsheets ?? '—'} Google Таблиц и {importPreview.external_links.length} внешних ссылок. Строк с ошибкой ссылки или вложенности: {importPreview.warnings.length}.</p>{importPreview.warnings.length > 0 && <details><summary>Показать строки с ошибками</summary>{importPreview.warnings.map(item => <p key={item.row}>Строка {item.row}: {item.reason}</p>)}</details>}<div className="review-actions"><button onClick={() => setImportPreview(null)}>Закрыть</button><button className="primary" disabled={importBusy || importPreview.new_articles + importPreview.new_folders === 0} onClick={runImport}>Добавить новые записи</button></div></div>}
    {loading ? mode === 'user' ? <LearnerLoading label="Загружаем базу знаний" /> : <p>Загружаем базу знаний…</p> : catalogLoaded ? explorer() : <div className="panel knowledge-load-error" role="status"><h2>База знаний не загрузилась</h2><p>Материалы не изменились. Проверьте соединение и попробуйте ещё раз.</p><button type="button" onClick={() => { setError(''); setLoading(true); void reload().catch(cause => setError((cause as Error).message)).finally(() => setLoading(false)) }}>Повторить загрузку</button></div>}
    {grantTarget && <div className="knowledge-move-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setGrantTarget(null) }}>
      <section className="knowledge-grant-dialog" role="dialog" aria-modal="true" aria-labelledby="knowledge-grant-title">
        <div className="knowledge-grant-head"><h2 id="knowledge-grant-title">Доступ — {grantTarget.type === 'folder' ? catalog.folders.find(folder => folder.id === grantTarget.id)?.title : catalog.articles.find(article => article.id === grantTarget.id)?.title}</h2><button type="button" aria-label="Закрыть окно доступа" onClick={() => setGrantTarget(null)}><X size={20} aria-hidden="true" /></button></div>
        <p>{grantTarget.type === 'folder' ? 'Выберите сотрудников и отделы. Доступ к папке распространяется на её содержимое.' : 'Выберите сотрудников и отделы, которым будет доступна эта статья.'}</p>
        <div className="knowledge-existing-grants"><div className="knowledge-grants-heading"><h3>Действующий доступ <span>{existingGrants.length}</span></h3>{existingGrants.length > 0 && <button type="button" aria-expanded={grantsExpanded} onClick={() => setGrantsExpanded(value => !value)}>{grantsExpanded ? 'Скрыть доступ' : 'Показать доступ'}<ChevronDown size={16} aria-hidden="true" /></button>}</div>{grantsExpanded && existingGrants.length > 0 && <div className="knowledge-existing-grants-list">{existingGrants.map(grant => { const person = grantEmployees.find(item => String(item.bitrix_id) === grant.subject_id); const department = departments.find(row => String(row.id) === grant.subject_id); return <div className="knowledge-existing-grant" key={grant.id}>
          <div className="knowledge-existing-grant-info">{grant.subject_type === 'employee' && person && <EmployeeAvatar person={person} />}<strong>{grant.subject_type === 'employee' ? person?.name || `Сотрудник #${grant.subject_id}` : department?.title || `Отдел #${grant.subject_id}`}</strong>{grant.subject_type !== 'employee' && department && <DepartmentAccessPreview department={department} children={subdepartments(department.id)} employees={grantEmployees} includeChildren={grant.subject_type === 'subdepartment'} />}</div>
          <button type="button" disabled={grantBusy} onClick={() => void removeGrant(grant.id)}>Отозвать</button></div> })}</div>}</div>
        <div className="knowledge-grant-groups">
          <GrantSelect label="Сотрудники" value="" onChange={() => {}} values={grantSelections.employee} onToggle={id => toggleGrantSelection('employee', id)} searchable options={grantEmployees.map(person => ({ value: String(person.bitrix_id), label: person.name, extra: <EmployeeAvatar person={person} /> }))} />
          <GrantSelect label="Только сотрудники отделов" value="" onChange={() => {}} values={grantSelections.department} onToggle={id => toggleGrantSelection('department', id)} searchable options={departments.map(department => ({ value: String(department.id), label: department.title, extra: <DepartmentAccessPreview department={department} children={[]} employees={grantEmployees} includeChildren={false} /> }))} />
          <GrantSelect label="Отделы со всеми подотделами" value="" onChange={() => {}} values={grantSelections.subdepartment} onToggle={id => toggleGrantSelection('subdepartment', id)} searchable options={departments.map(department => ({ value: String(department.id), label: department.title, extra: <DepartmentAccessPreview department={department} children={subdepartments(department.id)} employees={grantEmployees} includeChildren /> }))} />
          <GrantSelect label="Руководители отделов" value="" onChange={() => {}} values={grantSelections.department_head} onToggle={id => toggleGrantSelection('department_head', id)} searchable options={departments.map(department => ({ value: String(department.id), label: department.title, extra: <span className="grant-department-children">{department.head_bitrix_id ? `Сейчас: ${grantEmployees.find(person => person.bitrix_id === department.head_bitrix_id)?.name || 'руководитель отдела'}` : 'Руководитель не назначен'}</span> }))} />
        </div>
        {Object.values(grantSelections).some(ids => ids.length > 0) && <div className="knowledge-grant-pending"><strong>Будет добавлен доступ</strong><div className="grant-selected-list">{(Object.entries(grantSelections) as ['employee' | 'department' | 'subdepartment' | 'department_head', string[]][]).flatMap(([type, ids]) => ids.map(id => <button type="button" key={`${type}:${id}`} onClick={() => toggleGrantSelection(type, id)}>{type === 'employee' ? grantEmployees.find(person => String(person.bitrix_id) === id)?.name : departments.find(department => String(department.id) === id)?.title}{type === 'subdepartment' ? ' · с подотделами' : type === 'department_head' ? ' · руководитель' : ''}<X size={13} aria-hidden="true" /></button>))}</div></div>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="review-actions"><button onClick={() => setGrantTarget(null)}>Отмена</button><button className="primary" disabled={!Object.values(grantSelections).some(ids => ids.length) || grantBusy} onClick={grantAccess}>Открыть доступ</button></div>
      </section>
    </div>}
    {moveDialog()}
    {copyDialog()}
    {trashDialog()}
    {trashCatalogDialog()}
    {bulkDialog()}
  </>
}
