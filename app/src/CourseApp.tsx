import GlassSelect from './GlassSelect'
import BackButton from './BackButton'
import LearnerLoading from './LearnerLoading'
import { appConfirm, appPrompt } from './AppDialog'
import { ChevronDown, GripVertical, MoreHorizontal, Plus, Eye, Copy, Pencil, FileText, ClipboardList, Users } from 'lucide-react'
import { lazy, startTransition, Suspense, useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import './App.css'

const KnowledgePanel = lazy(() => import('./KnowledgePanel'))
const CourseArticleEditor = lazy(() => import('./CourseArticleEditor'))
const LearningPanel = lazy(() => import('./LearningPanel'))
const CampaignWizard = lazy(() => import('./CampaignWizard'))
const TestEditor = lazy(() => import('./TestEditor'))
const ReviewPanel = lazy(() => import('./ReviewPanel'))
const SettingsPanel = lazy(() => import('./SettingsPanel'))
const ProfilePanel = lazy(() => import('./ProfilePanel'))
const CopyMaterialDialog = lazy(() => import('./CopyMaterialDialog'))
const CoursePreview = lazy(() => import('./CoursePreview'))
const MobileOnboarding = lazy(() => import('./MobileOnboarding'))

type User = { id: string; name: string; role: string; onboarding_seen?: boolean }
type CourseItem = { id: string; kind: 'article' | 'test'; article_id: string | null; test_id: string | null; title: string; position: number; required: boolean }
type Section = { id: string; title: string; position: number; items?: CourseItem[] }
type Course = { id: string; title: string; description: string; mode: 'free' | 'sequential'; status: string; row_version: number; updated_at: string; sections?: Section[] }
type Staff = { id: string; bitrix_id: number; name: string; local_role: string; effective_role: string; active: boolean }
type Campaign = { id: string; title: string; status: string; recipient_count: number }
const api = '/education-next/api'
const rank: Record<string, number> = { employee: 0, teacher: 1, editor: 2, admin: 3, developer: 4 }
const roleNames: Record<string, string> = { employee: 'Пользователь', teacher: 'Преподаватель', editor: 'Редактор', admin: 'Администратор', developer: 'Разработчик' }

function legacyRevisionLink() {
  const query = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.replace(/^#\??/, ''))
  const section = query.get('section') ?? hash.get('section')
  if (section !== 'revisions' && section !== 'revision') return null
  return { articleId: query.get('article') ?? query.get('article_id') ?? hash.get('article') ?? hash.get('article_id') ?? '',
    revisionId: query.get('revision') ?? query.get('revision_id') ?? hash.get('revision') ?? hash.get('revision_id') ?? '' }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...options })
  if (!response.ok) {
    if (response.status === 401) throw new Error('Сессия закончилась. Откройте приложение из Битрикс24 заново.')
    const body = await response.json().catch(() => null) as { detail?: unknown } | null
    if (typeof body?.detail === 'string') throw new Error(body.detail)
    if (response.status === 403) throw new Error('Недостаточно прав для этого действия.')
    if (response.status === 409) throw new Error('Курс изменён в другом окне. Обновите страницу перед сохранением.')
    throw new Error(`Не удалось выполнить действие (${response.status}). Попробуйте ещё раз.`)
  }
  return response.json() as Promise<T>
}

export default function CourseApp() {
  useEffect(() => {
    const selector = 'details.knowledge-create-menu, details.course-menu, .review-detail-actions details'
    const closeExcept = (inside: Element | null) => {
      document.querySelectorAll<HTMLDetailsElement>(`${selector.split(', ').join('[open], ')}[open]`).forEach(menu => {
        if (menu !== inside && !menu.contains(inside)) menu.open = false
      })
    }
    const onPointerDown = (event: PointerEvent) => closeExcept((event.target as Element).closest(selector))
    const onFocus = (event: FocusEvent) => closeExcept((event.target as Element).closest(selector))
    const onClick = (event: MouseEvent) => {
      const button = (event.target as Element).closest('button')
      const menu = button?.closest<HTMLDetailsElement>(selector)
      if (menu && button && menu.querySelector(':scope > div')?.contains(button)) menu.open = false
    }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeExcept(null) }
    const onToggle = (event: Event) => {
      const menu = event.target as HTMLDetailsElement
      if (menu.matches(selector) && menu.open) closeExcept(menu)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('toggle', onToggle, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('toggle', onToggle, true)
    }
  }, [])
  const [revisionLink] = useState(legacyRevisionLink)
  const [user, setUser] = useState<User | null>(null)
  const canEdit = !!user && rank[user.role] >= rank.editor
  const [courses, setCourses] = useState<Course[]>([])
  const [course, setCourse] = useState<Course | null>(null)
  const [savedCourse, setSavedCourse] = useState<Pick<Course, 'id' | 'title' | 'description' | 'mode'> | null>(null)
  const savingCourseRef = useRef(false)
  const [courseArticleId, setCourseArticleId] = useState<string | null>(null)
  const [courseTestId, setCourseTestId] = useState<string | null>(null)
  const [coursePreview, setCoursePreview] = useState(false)
  const [copyIntoSection, setCopyIntoSection] = useState<Section | null>(null)
  const [campaignOpen, setCampaignOpen] = useState(false)
  const [materialTarget, setMaterialTarget] = useState<{ type: 'course_article' | 'course_test'; id: string; title: string } | null>(null)
  const [materialCampaigns, setMaterialCampaigns] = useState<Campaign[]>([])
  const [selectedMaterialCampaign, setSelectedMaterialCampaign] = useState<Campaign | null>(null)
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null)
  const [courseCampaigns, setCourseCampaigns] = useState<Campaign[]>([])
  const [view, setView] = useState<'user' | 'admin'>('user')
  const [adminTab, setAdminTab] = useState<'courses' | 'reviews' | 'knowledge' | 'employees' | 'settings'>('courses')
  const [staff, setStaff] = useState<Staff[]>([])
  const [staffHasMore, setStaffHasMore] = useState(false)
  const [staffSearch, setStaffSearch] = useState('')
  const [userTab, setUserTab] = useState<'learning' | 'knowledge' | 'profile'>('learning')
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const autoOnboardingAttempted = useRef(false)
  const [onboardingScene, setOnboardingScene] = useState<string | null>(null)
  const [learningTab, setLearningTab] = useState<'courses' | 'updates'>('courses')
  const [learnerPanelVersion, setLearnerPanelVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [titleForm, setTitleForm] = useState<{ kind: 'course' | 'section' | 'article' | 'test'; section?: Section } | null>(null)
  const [titleValue, setTitleValue] = useState('')
  const [editingCourseTitle, setEditingCourseTitle] = useState(false)
  const [editingSection, setEditingSection] = useState<{ id: string; title: string } | null>(null)

  function showTitleForm(kind: 'course' | 'section' | 'article' | 'test', section?: Section) {
    setTitleValue('')
    setTitleForm({ kind, section })
    setError('')
  }

  async function submitTitleForm() {
    const form = titleForm
    const title = titleValue.trim()
    if (!form || !title || saving) return
    let completed = false
    if (form.kind === 'course') completed = await create(title)
    else if (form.kind === 'section') completed = await addSection(title)
    else if (form.kind === 'article' && form.section) completed = await addArticle(form.section, title)
    else if (form.kind === 'test' && form.section) completed = await addTest(form.section, title)
    if (completed) { setTitleForm(null); setTitleValue('') }
  }

  useEffect(() => {
    request<User>('/auth/me').then(found => {
      setUser(found)
      if (revisionLink && rank[found.role] >= rank.teacher) { setView('admin'); setAdminTab('knowledge') }
    }).catch(e => setError(e.message)).finally(() => setLoading(false))
  }, [revisionLink])
  useEffect(() => {
    if (!user) return
    void Promise.allSettled([import('./LearningPanel'), import('./KnowledgePanel'), import('./ProfilePanel')])
  }, [user])
  useEffect(() => {
    if (!user || rank[user.role] < rank.teacher) return
    request<Course[]>(`/admin/courses?search=${encodeURIComponent(search)}`).then(setCourses).catch(e => setError(e.message))
  }, [user, search])
  useEffect(() => {
    if (!user || view !== 'admin' || adminTab !== 'employees' || rank[user.role] < rank.admin) return
    let active = true
    const timer = window.setTimeout(() => {
      request<Staff[]>(`/admin/employees?limit=100&search=${encodeURIComponent(staffSearch)}`)
        .then(rows => { if (active) { setStaff(rows); setStaffHasMore(rows.length === 100) } })
        .catch(e => { if (active) setError(e.message) })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [user, view, adminTab, staffSearch])

  async function loadMoreStaff() {
    setSaving(true); setError('')
    try {
      const rows = await request<Staff[]>(`/admin/employees?limit=100&offset=${staff.length}&search=${encodeURIComponent(staffSearch)}`)
      setStaff(current => [...current, ...rows]); setStaffHasMore(rows.length === 100)
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  async function changeRole(person: Staff, role: string) {
    if (role === person.local_role) return
    const reason = (await appPrompt(`Причина изменения роли сотрудника ${person.name}`))?.trim()
    if (!reason) return
    if (reason.length < 10) { setError('Укажите причину не короче 10 символов.'); return }
    if (!await appConfirm(`Назначить роль «${roleNames[role]}» сотруднику ${person.name}?`)) return
    setSaving(true); setError('')
    try {
      const updated = await request<Staff>(`/admin/employees/${person.id}/role`, { method: 'PUT', body: JSON.stringify({ role, reason }) })
      setStaff(rows => rows.map(row => row.id === updated.id ? updated : row))
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  async function open(id: string) {
    setError('')
    setCoursePreview(false)
    setCopyIntoSection(null)
    setMaterialTarget(null)
    setSelectedMaterialCampaign(null)
    try {
      const [courseData, campaignsData] = await Promise.all([
        request<Course>(`/admin/courses/${id}`),
        request<Campaign[]>(`/admin/campaigns?target_type=course&target_id=${id}`),
      ])
      let restored = courseData
      try {
        const stored = JSON.parse(sessionStorage.getItem(`course-draft:${id}`) || 'null') as Partial<Course> | null
        if (stored?.row_version === courseData.row_version) restored = { ...courseData,
          title: stored.title ?? courseData.title, description: stored.description ?? courseData.description,
          mode: stored.mode ?? courseData.mode }
        else if (stored) setError('Черновик курса сохранился в этом браузере, но курс изменился на сервере. Скопируйте нужный текст перед повторным редактированием.')
      } catch { /* Browser storage is optional. */ }
      setCourse(restored); setSavedCourse(courseData); setCourseCampaigns(campaignsData)
    } catch (e) { setError((e as Error).message) }
  }
  async function openMaterial(type: 'course_article' | 'course_test', id: string, title: string) {
    setError('')
    try {
      const rows = await request<Campaign[]>(`/admin/campaigns?target_type=${type}&target_id=${id}`)
      setMaterialCampaigns(rows)
      setSelectedMaterialCampaign(null)
      setMaterialTarget({ type, id, title })
    } catch (e) { setError((e as Error).message) }
  }
  async function create(title: string) {
    setSaving(true); setError('')
    try {
      const created = await request<Course>('/admin/courses', { method: 'POST', body: JSON.stringify({ title }) })
      setCourses(old => [created, ...old]); await open(created.id)
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setSaving(false) }
  }
  async function copyCourse() {
    if (!course || !await appConfirm(`Создать независимую копию курса «${course.title}»?`)) return
    setSaving(true); setError('')
    try {
      const copied = await request<Course>(`/admin/courses/${course.id}/copy`, { method: 'POST' })
      setCourses(rows => [copied, ...rows]); setCourse(copied); setSavedCourse(copied)
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  async function save() {
    if (!course || savingCourseRef.current) return
    savingCourseRef.current = true
    setSaving(true); setError('')
    const submitted = { id: course.id, title: course.title, description: course.description, mode: course.mode }
    try {
      const updated = await request<Course>(`/admin/courses/${course.id}`, { method: 'PUT', body: JSON.stringify({ title: course.title, description: course.description, mode: course.mode, row_version: course.row_version }) })
      setCourse(current => current?.id === updated.id ? { ...current, row_version: updated.row_version, updated_at: updated.updated_at } : current)
      setSavedCourse(submitted)
      try {
        const key = `course-draft:${course.id}`
        const stored = JSON.parse(sessionStorage.getItem(key) || 'null') as Partial<Course> | null
        if (stored?.title === submitted.title && stored.description === submitted.description && stored.mode === submitted.mode)
          sessionStorage.removeItem(key)
      } catch { /* Browser storage is optional. */ }
      setCourses(old => old.map(item => item.id === updated.id ? updated : item))
    } catch (e) { setError((e as Error).message) } finally { savingCourseRef.current = false; setSaving(false) }
  }
  const courseDirty = Boolean(course && savedCourse?.id === course.id &&
    (course.title !== savedCourse.title || course.description !== savedCourse.description || course.mode !== savedCourse.mode))
  useEffect(() => {
    if (!course || !courseDirty) return
    try { sessionStorage.setItem(`course-draft:${course.id}`, JSON.stringify({
      row_version: course.row_version, title: course.title, description: course.description, mode: course.mode,
    })) } catch { /* Browser storage is optional. */ }
  }, [courseDirty, course?.id, course?.row_version, course?.title, course?.description, course?.mode])
  useEffect(() => {
    if (!courseDirty || saving || !canEdit) return
    const timer = window.setTimeout(() => { void save() }, 1200)
    return () => window.clearTimeout(timer)
  }, [courseDirty, course?.title, course?.description, course?.mode, saving, canEdit])
  useEffect(() => {
    if (!courseDirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [courseDirty])
  async function addSection(title: string) {
    if (!course) return false
    setSaving(true); setError('')
    try {
      const section = await request<Section & { row_version: number }>(`/admin/courses/${course.id}/sections`, { method: 'POST', body: JSON.stringify({ title, row_version: course.row_version }) })
      setCourse({ ...course, row_version: section.row_version, sections: [...(course.sections ?? []), section] })
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setSaving(false) }
  }
  async function renameSection(section: Section, title: string) {
    if (!course) return false
    if (title === section.title) return true
    setSaving(true); setError('')
    try {
      const changed = await request<Section & { row_version: number }>(`/admin/courses/${course.id}/sections/${section.id}`, { method: 'PUT', body: JSON.stringify({ title, row_version: course.row_version }) })
      setCourse({ ...course, row_version: changed.row_version, sections: course.sections?.map(row => row.id === section.id ? { ...row, title: changed.title } : row) })
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setSaving(false) }
  }
  async function addArticle(section: Section, title: string) {
    if (!course) return false
    setSaving(true); setError('')
    try {
      const created = await request<CourseItem & { row_version: number }>(`/admin/courses/${course.id}/sections/${section.id}/articles`, { method: 'POST', body: JSON.stringify({ title, row_version: course.row_version }) })
      setCourse({ ...course, row_version: created.row_version, sections: course.sections?.map(row => row.id === section.id ? { ...row, items: [...(row.items ?? []), created] } : row) })
      setCourseArticleId(created.article_id)
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setSaving(false) }
  }
  async function toggleItemRequirement(item: CourseItem) {
    if (!course) return
    setSaving(true); setError('')
    try {
      const changed = await request<{ id: string; required: boolean; row_version: number }>(`/admin/courses/${course.id}/items/${item.id}/requirement`, {
        method: 'PUT', body: JSON.stringify({ required: !item.required, row_version: course.row_version }),
      })
      setCourse(current => current ? { ...current, row_version: changed.row_version,
        sections: current.sections?.map(section => ({ ...section, items: section.items?.map(row =>
          row.id === changed.id ? { ...row, required: changed.required } : row) })) } : current)
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  async function copyItem(section: Section, item: CourseItem) {
    if (!course || !await appConfirm(`Создать независимую копию материала «${item.title}» в разделе «${section.title}»?`)) return
    setSaving(true); setError('')
    try {
      await request(`/admin/courses/${course.id}/sections/${section.id}/copy-item`, { method: 'POST',
        body: JSON.stringify({ source_item_id: item.id, row_version: course.row_version }) })
      await open(course.id)
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }
  async function addTest(section: Section, title: string) {
    if (!course) return false
    setSaving(true); setError('')
    try {
      const created = await request<CourseItem & { row_version: number }>(`/admin/courses/${course.id}/sections/${section.id}/tests`, { method: 'POST', body: JSON.stringify({ title, row_version: course.row_version }) })
      setCourse({ ...course, row_version: created.row_version, sections: course.sections?.map(row => row.id === section.id ? { ...row, items: [...(row.items ?? []), created] } : row) })
      setCourseTestId(created.test_id)
      return true
    } catch (e) { setError((e as Error).message); return false } finally { setSaving(false) }
  }
  async function returnFromArticle() {
    setCourseArticleId(null)
    if (course) await open(course.id)
  }
  async function returnFromTest() {
    setCourseTestId(null)
    if (course) await open(course.id)
  }
  async function activateCourse() {
    if (!course) return
    setSaving(true); setError('')
    try {
      const activated = await request<{ status: string; row_version: number }>(`/admin/courses/${course.id}/activate`, { method: 'POST', body: JSON.stringify({ row_version: course.row_version, confirmed: true }) })
      setCourse({ ...course, status: activated.status, row_version: activated.row_version })
      setCourses(rows => rows.map(item => item.id === course.id ? { ...item, status: activated.status, row_version: activated.row_version } : item))
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  async function reorderProgram(sections: Section[]) {
    if (!course) return
    setSaving(true); setError('')
    try {
      const result = await request<{ row_version: number }>(`/admin/courses/${course.id}/program/order`, {
        method: 'PUT', body: JSON.stringify({ row_version: course.row_version,
          sections: sections.map(section => ({ id: section.id, item_ids: (section.items || []).map(item => item.id) })) }),
      })
      setCourse({ ...course, row_version: result.row_version, sections })
    } catch (e) { setError((e as Error).message) } finally { setSaving(false) }
  }

  function dropProgram(event: DragEvent, targetSectionId: string, targetItemId?: string) {
    event.preventDefault(); event.stopPropagation()
    if (!course?.sections || !canEdit || saving) return
    let dragged: { type: 'section' | 'item'; id: string }
    try { dragged = JSON.parse(event.dataTransfer.getData('application/rtm-program')) }
    catch { return }
    const sections = course.sections.map(section => ({ ...section, items: [...(section.items || [])] }))
    if (dragged.type === 'section') {
      const from = sections.findIndex(section => section.id === dragged.id)
      const to = sections.findIndex(section => section.id === targetSectionId)
      if (from < 0 || to < 0 || from === to) return
      const [moved] = sections.splice(from, 1)
      sections.splice(to, 0, moved)
    } else if (dragged.type === 'item') {
      const source = sections.find(section => section.items?.some(item => item.id === dragged.id))
      const target = sections.find(section => section.id === targetSectionId)
      if (!source || !target) return
      const index = source.items!.findIndex(item => item.id === dragged.id)
      const [moved] = source.items!.splice(index, 1)
      const insertAt = targetItemId ? target.items!.findIndex(item => item.id === targetItemId) : target.items!.length
      target.items!.splice(insertAt < 0 ? target.items!.length : insertAt, 0, moved)
    }
    void reorderProgram(sections)
  }

  const navigateLearner = useCallback((next: 'learning' | 'knowledge' | 'profile') => {
    if (next !== userTab) startTransition(() => setUserTab(next))
  }, [userTab])
  const closeOnboarding = () => { void fetch('/education-next/api/my/onboarding/end', { method: 'POST', credentials: 'include' }); setOnboardingOpen(false); setOnboardingScene(null); setUserTab('learning'); setLearningTab('courses') }
  const startOnboarding = async () => {
    if (window.matchMedia('(max-width:760px)').matches) {
      try {
        const response = await fetch('/education-next/api/my/onboarding/restart', { method: 'POST', credentials: 'include' })
        if (!response.ok) throw new Error('Не удалось подготовить учебные примеры. Попробуйте ещё раз.')
      } catch (error) { window.alert((error as Error).message); return }
      setOnboardingScene('courses')
      setUserTab('learning')
      setLearningTab('courses')
    }
    setOnboardingOpen(true)
  }
  const selectOnboardingSection = async (section: 'learning' | 'knowledge' | 'profile') => {
    if (section === 'learning') {
      const response = await fetch('/education-next/api/my/onboarding/restart', { method: 'POST', credentials: 'include' })
      if (!response.ok) throw new Error('Не удалось подготовить учебный курс. Попробуйте ещё раз.')
    }
    setUserTab(section)
    if (section === 'learning') setLearningTab('courses')
    setLearnerPanelVersion(value => value + 1)
  }
  useEffect(() => {
    if (loading || !user || view !== 'user' || revisionLink || user.onboarding_seen !== false || autoOnboardingAttempted.current ||
      !window.matchMedia('(max-width:760px)').matches) return
    autoOnboardingAttempted.current = true
    void startOnboarding()
  }, [loading, user, view, revisionLink])
  return <>
    <header><div className="learner-brandline">{user && view === 'user' && <button className="onboarding-header-button" type="button" aria-label="Как пользоваться приложением" title="Как пользоваться приложением" disabled={onboardingOpen} onClick={() => void startOnboarding()}>?</button>}<b className="brand">RTM<span>Education</span></b></div>{user && (view === 'admin' ? <nav aria-label="Разделы админки"><button className={adminTab === 'courses' ? 'active' : ''} onClick={() => { setAdminTab('courses'); setCourse(null); setCourseArticleId(null); setCourseTestId(null); setCampaignOpen(false) }}>Курсы</button><button className={adminTab === 'reviews' ? 'active' : ''} onClick={() => { setAdminTab('reviews'); setCourse(null) }}>Центр проверок</button><button className={adminTab === 'knowledge' ? 'active' : ''} onClick={() => { setAdminTab('knowledge'); setCourse(null) }}>База знаний</button><button className={adminTab === 'employees' ? 'active' : ''} disabled={rank[user.role] < rank.admin} onClick={() => { setAdminTab('employees'); setCourse(null) }}>Сотрудники</button><button className={adminTab === 'settings' ? 'active' : ''} disabled={rank[user.role] < rank.admin} onClick={() => { setAdminTab('settings'); setCourse(null); setMaterialTarget(null) }}>Настройки</button></nav> : <nav aria-label="Разделы" data-current-tab={userTab}><button className={userTab === 'learning' ? 'active' : ''} onClick={() => navigateLearner('learning')}>Обучение</button><button className={userTab === 'knowledge' ? 'active' : ''} onClick={() => navigateLearner('knowledge')}>База знаний</button><button className={userTab === 'profile' ? 'active' : ''} onClick={() => navigateLearner('profile')}>Профиль</button></nav>)}<small>{user?.name ?? 'RTM Обучение Next'}</small>{user && rank[user.role] >= rank.teacher && <button className="switch-view" onClick={() => { setView(view === 'admin' ? 'user' : 'admin'); setCourse(null); setCourseArticleId(null); setCourseTestId(null); setCampaignOpen(false); setAdminTab('courses') }}>{view === 'admin' ? 'К обучению' : 'Админка'}</button>}</header>
    <main className={view === 'user' ? 'learner-main' : 'admin-main'}>
      <Suspense fallback={view === 'user' ? <LearnerLoading /> : <p role="status">Загружаем раздел…</p>}>
      {loading && <p role="status">Загружаем профиль…</p>}
      {error && <div className="error" role="alert">{error}</div>}
      {titleForm && <div className="course-title-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setTitleForm(null) }}><form className="panel title-form course-title-dialog" role="dialog" aria-modal="true" aria-label={titleForm.kind === 'course' ? 'Новый курс' : titleForm.kind === 'section' ? 'Новый раздел' : titleForm.kind === 'article' ? 'Новая статья курса' : 'Новый тест'} onKeyDown={event => { if (event.key === 'Escape' && !saving) setTitleForm(null) }} onSubmit={event => { event.preventDefault(); void submitTitleForm() }}>
        <h2>{titleForm.kind === 'course' ? 'Новый курс' : titleForm.kind === 'section' ? 'Новый раздел' : titleForm.kind === 'article' ? 'Новая статья курса' : 'Новый тест'}</h2>
        <label>Название<input autoFocus maxLength={240} value={titleValue} onChange={event => setTitleValue(event.target.value)} /></label>
        <div className="review-actions"><button className="primary" type="submit" disabled={saving || !titleValue.trim()}>Сохранить</button><button type="button" onClick={() => setTitleForm(null)}>Отмена</button></div>
      </form></div>}
      {!loading && user && view === 'user' && <div className="learner-screen" key={`${userTab}:${learnerPanelVersion}`}>{userTab === 'learning' ? <LearningPanel tab={learningTab} onTabChange={setLearningTab} onboardingScene={onboardingScene} /> : userTab === 'knowledge' ? <KnowledgePanel mode="user" role={user.role} /> : <ProfilePanel onOpenOnboarding={() => void startOnboarding()} />}</div>}
      {!loading && user && view === 'user' && onboardingOpen && <MobileOnboarding onClose={closeOnboarding} onSelectSection={selectOnboardingSection} />}
      {!loading && user && view === 'admin' && adminTab === 'settings' && rank[user.role] >= rank.admin && <SettingsPanel />}
      {!loading && user && view === 'admin' && adminTab === 'knowledge' && rank[user.role] >= rank.teacher && <KnowledgePanel mode="admin" role={user.role} initialArticleId={revisionLink?.articleId} initialRevisionId={revisionLink?.revisionId} legacyRevisionSearch={Boolean(revisionLink)} />}
      {!loading && user && view === 'admin' && adminTab === 'reviews' && rank[user.role] >= rank.teacher && <ReviewPanel />}
      {!loading && user && view === 'admin' && adminTab === 'employees' && rank[user.role] >= rank.admin && <>
        <div className="crumb">Рабочее пространство / Сотрудники</div>
        <div className="heading"><div><h1>Сотрудники</h1><p>Роли определяют доступ к управлению обучением.</p></div></div>
        <div className="search"><input aria-label="Поиск сотрудников" placeholder="Имя или ID Битрикс24" value={staffSearch} onChange={e => setStaffSearch(e.target.value)} /><span>Показано сотрудников: {staff.length}</span></div>
        <div className="table"><table><thead><tr><th>Сотрудник</th><th>ID Битрикс24</th><th>Роль</th><th>Статус</th></tr></thead><tbody>{staff.map(person => <tr key={person.id}><td><b>{person.name}</b></td><td>{person.bitrix_id}</td><td>{person.bitrix_id === 36 ? <span>Разработчик · защищено</span> : person.id === user.id ? <span>{roleNames[person.effective_role]} · ваша роль</span> : <GlassSelect aria-label={`Роль: ${person.name}`} value={person.local_role} disabled={!person.active || saving} onChange={e => changeRole(person, e.target.value)}><option value="employee">Пользователь</option><option value="teacher">Преподаватель</option><option value="editor">Редактор</option><option value="admin">Администратор</option></GlassSelect>}{person.bitrix_id !== 36 && person.effective_role !== person.local_role && <small className="role-note">Права администратора получены из Битрикс24</small>}</td><td>{person.active ? 'Активен' : 'Неактивен'}</td></tr>)}</tbody></table>{staff.length === 0 && <div className="empty">Сотрудники появятся после входа через Битрикс24.</div>}</div>{staffHasMore && <button className="load-more" disabled={saving} onClick={loadMoreStaff}>Показать ещё</button>}
      </>}
      {!loading && user && view === 'admin' && adminTab === 'courses' && rank[user.role] >= rank.teacher && course && courseArticleId && <CourseArticleEditor courseId={course.id} articleId={courseArticleId} canEdit={canEdit} onBack={returnFromArticle} />}
      {!loading && user && view === 'admin' && adminTab === 'courses' && rank[user.role] >= rank.teacher && course && courseTestId && <TestEditor testId={courseTestId} onBack={returnFromTest} />}
      {!loading && user && view === 'admin' && adminTab === 'courses' && canEdit && course && coursePreview && !courseArticleId && !courseTestId && <CoursePreview course={course} onBack={() => setCoursePreview(false)} onEditItem={item => { setCoursePreview(false); if (item.kind === 'article') setCourseArticleId(item.article_id); else setCourseTestId(item.test_id) }} />}
      {!loading && user && view === 'admin' && adminTab === 'courses' && rank[user.role] >= rank.teacher && course && campaignOpen && !courseArticleId && !courseTestId && <CampaignWizard key={selectedCampaign?.id ?? 'new'} targetId={course.id} targetTitle={course.title} initialCampaign={selectedCampaign} onBack={() => { setCampaignOpen(false); setSelectedCampaign(null); void open(course.id) }} />}
      {!loading && user && view === 'admin' && adminTab === 'courses' && rank[user.role] >= rank.teacher && course && materialTarget && <><CampaignWizard key={selectedMaterialCampaign?.id ?? materialTarget.id} targetType={materialTarget.type} targetId={materialTarget.id} targetTitle={materialTarget.title} initialCampaign={selectedMaterialCampaign} onBack={() => { setMaterialTarget(null); setSelectedMaterialCampaign(null); void open(course.id) }} />{materialCampaigns.length > 0 && <section className="panel"><h2>Кампании материала</h2>{materialCampaigns.map(item => <button key={item.id} onClick={() => setSelectedMaterialCampaign(item)}>{item.title} · {item.status === 'active' ? 'активна' : 'черновик'} · получателей: {item.recipient_count}</button>)}</section>}</>}
      {!loading && user && view === 'admin' && adminTab === 'courses' && rank[user.role] >= rank.teacher && !coursePreview && !courseArticleId && !courseTestId && !campaignOpen && !materialTarget && (!course ? <>
        <div className="crumb">Рабочее пространство / Курсы</div>
        <div className="heading"><div><h1>Курсы</h1><p>Черновики и действующие программы обучения.</p></div>{canEdit && <button className="primary" disabled={saving} onClick={() => showTitleForm('course')}>Создать курс</button>}</div>
        <div className="search"><input aria-label="Поиск по названию курса" placeholder="Поиск по названию курса" value={search} onChange={e => setSearch(e.target.value)} /><span>Показано курсов: {courses.length}</span></div>
        <div className="table"><table><thead><tr><th>Курс</th><th>Режим</th><th>Изменён</th></tr></thead><tbody>{courses.map(item => <tr key={item.id} tabIndex={0} onClick={() => open(item.id)} onKeyDown={e => e.key === 'Enter' && open(item.id)}><td><b>{item.title}</b>{item.status === 'draft' && <small className="course-list-draft">Черновик</small>}</td><td>{item.mode === 'free' ? 'Свободный' : 'Последовательный'}</td><td>{new Date(item.updated_at).toLocaleDateString('ru-RU')}</td></tr>)}</tbody></table>{courses.length === 0 && <div className="empty">Курсов пока нет.</div>}</div>
      </> : <>
        <BackButton label="К курсам" onClick={() => { setCourse(null); setCourseArticleId(null); setCourseTestId(null); setCampaignOpen(false) }} />
        <div className="course-editor-layout"><div className="course-editor-main">
        <div className="heading"><div><div className="course-title-pill">{editingCourseTitle ? <input autoFocus aria-label="Название курса" value={course.title} maxLength={240} onChange={e => setCourse({ ...course, title: e.target.value })} onBlur={() => { setEditingCourseTitle(false); if (courseDirty) void save() }} onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() } }} /> : <h1>{course.title}</h1>}{canEdit && <button className="course-rename" aria-label="Изменить название курса" onClick={() => setEditingCourseTitle(true)}><Pencil size={16} aria-hidden="true" /></button>}</div><p>{course.status === 'active' ? 'Доступен для назначения' : 'Черновик'} · версия {course.row_version}</p></div><div className="course-actions">{canEdit && <><span className="course-save-state" role="status">{saving ? 'Сохраняется…' : courseDirty ? 'Не сохранено' : 'Сохранено'}</span><button className="primary" onClick={save} disabled={saving || !courseDirty}>{saving ? 'Сохраняем…' : 'Сохранить'}</button></>}<details className="course-menu"><summary>Ещё <ChevronDown size={16} aria-hidden="true" /></summary><div>{course.status === 'active' && <><button onClick={() => { setSelectedCampaign(null); setCampaignOpen(true) }}><Users size={17} aria-hidden="true" /> Назначить обучение</button>{courseCampaigns.length > 0 && <button onClick={() => { setSelectedCampaign(courseCampaigns.find(item => item.status === 'active') || courseCampaigns[0]); setCampaignOpen(true) }}><Users size={17} aria-hidden="true" /> Назначенные · {courseCampaigns.reduce((sum, item) => sum + item.recipient_count, 0)}</button>}</>}{canEdit && <button onClick={() => setCoursePreview(true)} disabled={saving}><Eye size={17} aria-hidden="true" /> Предпросмотр курса</button>}{canEdit && <button onClick={copyCourse} disabled={saving}><Copy size={17} aria-hidden="true" /> Создать копию</button>}{canEdit && course.status === 'draft' && <button onClick={() => void activateCourse()} disabled={saving}>Сделать доступным</button>}<div className="course-mode-options"><span>Режим прохождения</span>{([{ value: 'free', label: 'Свободный' }, { value: 'sequential', label: 'Последовательный' }] as const).map(option => <button key={option.value} type="button" disabled={!canEdit} aria-pressed={course.mode === option.value} onClick={() => setCourse({ ...course, mode: option.value })}>{option.label}</button>)}</div></div></details></div></div>
        <div className="panel course-settings"><h2>Описание курса</h2><textarea aria-label="Описание курса" value={course.description} disabled={!canEdit} onChange={e => setCourse({ ...course, description: e.target.value })} onBlur={() => { if (courseDirty) void save() }} /></div>
        <div className="panel course-program"><div className="panel-head"><h2>Программа</h2>{canEdit && <button disabled={saving} onClick={() => showTitleForm('section')}><Plus size={17} aria-hidden="true" /> Добавить раздел</button>}</div>
          {course.sections?.map((section, index) => <section key={section.id} className="course-section" onDragOver={e => e.preventDefault()} onDrop={e => dropProgram(e, section.id)}>
            <div className="course-section-head"><div className="course-section-name"><span className="course-drag-handle" draggable={canEdit && !saving} onDragStart={e => e.dataTransfer.setData('application/rtm-program', JSON.stringify({ type: 'section', id: section.id }))}><GripVertical size={18} aria-hidden="true" /></span>{editingSection?.id === section.id ? <input autoFocus aria-label={`Название раздела ${section.title}`} value={editingSection.title} maxLength={240} onChange={e => setEditingSection({ id: section.id, title: e.target.value })} onBlur={() => { if (editingSection.title.trim()) void renameSection(section, editingSection.title.trim()); setEditingSection(null) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditingSection(null) }} /> : <h3 draggable={canEdit && !saving} onDragStart={e => e.dataTransfer.setData('application/rtm-program', JSON.stringify({ type: 'section', id: section.id }))} title={canEdit ? 'Перетащите для изменения порядка' : undefined}>{index + 1}. {section.title}</h3>}{canEdit && <button className="course-rename" aria-label={`Переименовать раздел ${section.title}`} disabled={saving} onClick={() => setEditingSection({ id: section.id, title: section.title })}><Pencil size={15} aria-hidden="true" /></button>}</div>
              {canEdit && <div className="course-section-controls"><details className="course-menu"><summary><Plus size={16} aria-hidden="true" /> Добавить <ChevronDown size={14} aria-hidden="true" /></summary><div><button disabled={saving} onClick={() => showTitleForm('article', section)}>Добавить статью</button><button disabled={saving} onClick={() => showTitleForm('test', section)}>Добавить тест</button><button disabled={saving} onClick={() => setCopyIntoSection(section)}>Копировать из другого курса</button></div></details></div>}</div>
            {section.items?.map(item => <div className="course-item-row" key={item.id}><button className="course-item" draggable={canEdit && !saving} onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData('application/rtm-program', JSON.stringify({ type: 'item', id: item.id })) }} onDragOver={e => e.preventDefault()} onDrop={e => dropProgram(e, section.id, item.id)} disabled={item.kind === 'article' ? !item.article_id : !item.test_id} onClick={() => item.kind === 'article' ? item.article_id && setCourseArticleId(item.article_id) : item.test_id && setCourseTestId(item.test_id)}><GripVertical className="course-item-grip" size={18} aria-hidden="true" />{item.kind === 'article' ? <FileText className="course-item-kind course-item-kind-article" size={19} aria-hidden="true" /> : <ClipboardList className="course-item-kind course-item-kind-test" size={19} aria-hidden="true" />}<b>{item.title}</b></button>{canEdit && <button className="course-rename" aria-label={`Переименовать ${item.kind === 'article' ? 'статью' : 'тест'} ${item.title}`} disabled={saving} onClick={() => item.kind === 'article' ? item.article_id && setCourseArticleId(item.article_id) : item.test_id && setCourseTestId(item.test_id)}><Pencil size={15} aria-hidden="true" /></button>}<button className="course-requirement" type="button" aria-label={`${item.required ? 'Обязательно' : 'Необязательно'}: ${item.title}. Переключить`} aria-pressed={item.required} disabled={!canEdit || saving} onClick={() => void toggleItemRequirement(item)}>{item.required ? 'Обязательно' : 'Необязательно'}</button><details className="course-menu course-item-menu"><summary aria-label={`Действия: ${item.title}`}><MoreHorizontal size={19} strokeWidth={2.5} aria-hidden="true" /></summary><div><button onClick={() => { const id = item.kind === 'article' ? item.article_id : item.test_id; if (id) void openMaterial(item.kind === 'article' ? 'course_article' : 'course_test', id, item.title) }}>Назначить отдельно</button>{canEdit && <button disabled={saving} onClick={() => copyItem(section, item)}>Копировать</button>}</div></details></div>)}
            {!section.items?.length && <p>В разделе пока нет материалов.</p>}</section>)}{course.sections?.length === 0 && <p>Добавьте первый раздел курса.</p>}
        </div>
        </div></div>
      </>)}
      {!loading && user && view === 'admin' && adminTab === 'courses' && course && !coursePreview && !campaignOpen && !courseArticleId && !courseTestId && courseCampaigns.length > 0 && <div className="panel course-campaigns"><h2>Кампании курса</h2><div className="table"><table><thead><tr><th>Кампания</th><th>Статус</th><th>Получатели</th><th></th></tr></thead><tbody>{courseCampaigns.map(item => <tr key={item.id}><td>{item.title}</td><td>{item.status === 'active' ? 'Активна' : 'Черновик'}</td><td>{item.recipient_count}</td><td><button onClick={() => { setSelectedCampaign(item); setCampaignOpen(true) }}>Открыть</button></td></tr>)}</tbody></table></div></div>}
      {course && copyIntoSection && <CopyMaterialDialog targetCourseId={course.id} targetSectionId={copyIntoSection.id}
        targetSectionTitle={copyIntoSection.title} rowVersion={course.row_version}
        onClose={() => setCopyIntoSection(null)} onCopied={() => open(course.id)} />}
      </Suspense>
    </main>
  </>
}
