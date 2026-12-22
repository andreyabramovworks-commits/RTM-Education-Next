import { useEffect, useState } from 'react'
import { CircleCheckBig, Clock3, RotateCcw } from 'lucide-react'
import { appConfirm } from './AppDialog'

type Question = { id: string; kind: 'single' | 'multiple' | 'free_text'; prompt: string; required: boolean; image_asset_id: string | null; options: { id: string; text: string; image_asset_id: string | null }[]; answer: Record<string, unknown> | null; correction_required: boolean; review_comment: string | null }
type Attempt = { id: string; attempt_no: number; status: string; deadline_at: string | null; correction_deadline_at: string | null; questions: Question[] }
const api = '/education-next/api'

export default function TestAttemptPanel({ assignmentId, itemId, standaloneTest = false, title, hideTitle = false }: {
  assignmentId: string; itemId?: string; standaloneTest?: boolean; title: string; hideTitle?: boolean
}) {
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [answers, setAnswers] = useState<Record<string, { option_ids?: string[]; text?: string }>>({})
  const [outcome, setOutcome] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!attempt?.deadline_at && !attempt?.correction_deadline_at) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [attempt?.deadline_at, attempt?.correction_deadline_at])
  const deadline = attempt?.status === 'returned' && attempt.correction_deadline_at || attempt?.deadline_at
  const remaining = deadline ? Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / 1000)) : null

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return
    try { sessionStorage.setItem(`rtm-test-answers:${attempt.id}`, JSON.stringify(answers)) } catch { /* Storage can be unavailable in an iframe. */ }
  }, [attempt, answers])

  async function begin() {
    setBusy(true); setError(''); setOutcome('')
    try {
      const path = itemId ? `/my/assignments/${assignmentId}/items/${itemId}/attempts`
        : `/my/assignments/${assignmentId}/${standaloneTest ? 'test' : 'revision'}/attempts`
      const response = await fetch(`${api}${path}`, { method: 'POST', credentials: 'include' })
      if (!response.ok) {
        const detail = (await response.json().catch(() => null) as { detail?: string } | null)?.detail
        const message: Record<string, string> = {
          'Start assignment first': 'Сначала начните назначенное обучение.',
          'Read and acknowledge the revision first': 'Сначала прочитайте редакцию и подтвердите ознакомление.',
          'Previous attempt awaits review': 'Предыдущая попытка ожидает проверки преподавателя.',
          'No attempts left': 'Доступные попытки закончились. Обратитесь к преподавателю за дополнительной попыткой.',
          'Test has no questions': 'В тесте пока нет вопросов. Сообщите редактору материала.',
        }
        throw new Error(detail && message[detail] ? message[detail] : `Не удалось начать тест (${response.status}).`)
      }
      const data = await response.json() as Attempt
      setAttempt(data)
      const saved = (() => { try { return JSON.parse(sessionStorage.getItem(`rtm-test-answers:${data.id}`) || '{}') as Record<string, { option_ids?: string[]; text?: string }> } catch { return {} } })()
      setAnswers(Object.fromEntries(data.questions.map(question => [question.id,
        data.status === 'in_progress' ? (saved[question.id] ?? question.answer ?? {}) : (question.answer ?? {})])))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  function select(question: Question, optionId: string, checked: boolean) {
    setAnswers(current => {
      const previous = current[question.id]?.option_ids ?? []
      return { ...current, [question.id]: { option_ids: checked ? [...new Set([...previous, optionId])] : previous.filter(id => id !== optionId) } }
    })
  }

  async function submit() {
    if (!attempt) return
    const missing = attempt.questions.find(question => question.required && (question.kind === 'free_text'
      ? !answers[question.id]?.text?.trim()
      : !(answers[question.id]?.option_ids?.length)))
    if (missing) {
      setError(`Заполните ответ на вопрос ${attempt.questions.indexOf(missing) + 1}, затем отправьте тест.`)
      document.querySelectorAll('.test-attempt-question')[attempt.questions.indexOf(missing)]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    if (!await appConfirm(attempt.status === 'returned' ? 'Отправить исправленные ответы преподавателю?' : 'Отправить ответы на проверку?')) return
    setBusy(true); setError('')
    try {
      const correcting = attempt.status === 'returned'
      const corrections = Object.fromEntries(attempt.questions.filter(question => question.correction_required)
        .map(question => [question.id, answers[question.id]?.text ?? '']))
      const response = await fetch(`${api}/my/attempts/${attempt.id}/${correcting ? 'correct' : 'submit'}`, { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: correcting ? corrections : answers }) })
      if (!response.ok) throw new Error(response.status === 409 ? 'Время или состояние попытки изменилось. Обновите назначение.' : `Не удалось отправить ответы (${response.status}).`)
      const result = await response.json() as { status: string; correct_count: number | null; auto_count: number | null }
      try { sessionStorage.removeItem(`rtm-test-answers:${attempt.id}`) } catch { /* Storage can be unavailable. */ }
      setAttempt(null)
      setOutcome(result.status === 'passed' ? 'Тест сдан.' : result.status === 'pending_review' ? 'Ответы отправлены. Ожидается проверка преподавателя.' : 'Тест не сдан.')
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return <div className="test-attempt">
    {!hideTitle && <h2>{title}</h2>}
    {error && <div className="error" role="alert">{error}</div>}
    {outcome && <section className={`test-outcome ${outcome === 'Тест сдан.' ? 'test-outcome-passed' : ''}`} role="status">
      <span className="test-outcome-icon" aria-hidden="true">{outcome === 'Тест сдан.' ? <CircleCheckBig size={30} /> : outcome.startsWith('Ответы отправлены') ? <Clock3 size={30} /> : <RotateCcw size={30} />}</span>
      <div><h3>{outcome === 'Тест сдан.' ? 'Отлично, тест сдан!' : outcome === 'Тест не сдан.' ? 'Тест пока не сдан' : 'Ответы отправлены'}</h3><p>{outcome === 'Тест сдан.' ? 'Результат сохранён. Вы можете вернуться к обучению.' : outcome === 'Тест не сдан.' ? 'Проверьте доступные попытки и попробуйте ещё раз.' : 'Преподаватель проверит ответы. Результат появится в назначении.'}</p>{outcome === 'Тест не сдан.' && <button className="primary" onClick={begin}>Начать новую попытку</button>}</div>
    </section>}
    {!attempt && !outcome && <div className="panel test-attempt-intro"><p>Вопросы и время попытки фиксируются в момент начала. Закрытие вкладки не сбрасывает таймер.</p><button className="primary" data-onboarding="start-test" disabled={busy} onClick={begin}>Начать тест</button></div>}
    {attempt && <>
      {deadline && <p className="test-attempt-progress" role="timer"><Clock3 size={16} aria-hidden="true" />{remaining === 0 ? 'Время истекло. Отправьте ответы сейчас: есть короткий запас на передачу.' : `Осталось ${Math.floor((remaining ?? 0) / 60)}:${String((remaining ?? 0) % 60).padStart(2, '0')}`}</p>}
      {attempt.questions.map((question, index) => <section className="panel test-attempt-question" key={question.id}>
        <h3><span className="test-attempt-number">{index + 1}</span>{question.prompt || 'Вопрос без формулировки'}</h3>
        {question.kind === 'multiple' && <p className="test-question-hint">Можно выбрать несколько ответов</p>}
        {question.image_asset_id && <img className="test-image test-attempt-question-image" src={`${api}/media/${question.image_asset_id}`} alt={`Изображение вопроса ${index + 1}`} />}
        {question.review_comment && <p className="review-comment">Комментарий преподавателя: {question.review_comment}</p>}
        {question.kind === 'free_text' ? <textarea aria-label={`Ответ на вопрос ${index + 1}`} placeholder="Введите ответ" disabled={attempt.status === 'returned' && !question.correction_required} value={answers[question.id]?.text ?? ''} onChange={e => setAnswers(current => ({ ...current, [question.id]: { text: e.target.value } }))} />
          : <div className="test-attempt-options">{question.options.length ? question.options.map((option, optionIndex) => <label className="test-attempt-option" key={option.id}>
            <input disabled={attempt.status === 'returned'} type="checkbox" name={question.id} checked={(answers[question.id]?.option_ids ?? []).includes(option.id)} onChange={e => select(question, option.id, e.target.checked)} />
            <span className="test-attempt-choice" aria-hidden="true" />
            <span className="test-attempt-option-content"><span>{option.text || `Вариант ${optionIndex + 1}`}</span>{option.image_asset_id && <img className="test-image test-attempt-option-image" src={`${api}/media/${option.image_asset_id}`} alt={`Изображение варианта ${optionIndex + 1}`} />}</span>
          </label>) : <p className="error" role="alert">У вопроса нет вариантов ответа. Сообщите редактору теста.</p>}</div>}
      </section>)}
      <div className="test-attempt-actions"><button className="primary" disabled={busy || !attempt.questions.length} onClick={submit}>{busy ? 'Отправляем…' : attempt.status === 'returned' ? 'Отправить исправления' : 'Отправить ответы'}</button></div>
    </>}
  </div>
}
