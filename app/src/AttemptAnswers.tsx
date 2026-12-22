import { lazy, Suspense, useEffect, useState } from 'react'
import { CheckCircle2, CircleX, X } from 'lucide-react'
const ReviewPanel = lazy(() => import('./ReviewPanel'))

type Question = { id: string; prompt: string; kind: string; options: { id: string; text: string }[];
  correct_option_ids: string[]; answer: { option_ids?: string[]; text?: string } | null; is_correct: boolean | null }
type Answers = { attempt_no: number; status: string; review_status: string | null; submitted_at: string | null;
  correct_count: number | null; auto_count: number | null; questions: Question[] }

export default function AttemptAnswers({ attemptId, reviewId = null, onClose, onCompleted }: { attemptId: string; reviewId?: string | null; onClose: () => void; onCompleted?: () => void }) {
  const [data, setData] = useState<Answers | null>(null)
  const [error, setError] = useState('')
  const [reviewing, setReviewing] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch(`/education-next/api/admin/review-center/attempts/${attemptId}/answers`, { credentials: 'include', signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error('Не удалось загрузить ответы.'); return response.json() as Promise<Answers> })
      .then(setData).catch(cause => { if (!controller.signal.aborted) setError((cause as Error).message) })
    return () => controller.abort()
  }, [attemptId])
  return <div className="attempt-answers-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="attempt-answers-dialog" role="dialog" aria-modal="true" aria-label="Ответы на тест">
      <header><div><h2>{reviewing ? 'Проверка свободного ответа' : `Ответы · попытка № ${data?.attempt_no ?? '…'}`}</h2>{!reviewing && data?.submitted_at && <p>{new Date(data.submitted_at).toLocaleString('ru-RU')} · {data.correct_count ?? '—'} из {data.auto_count ?? '—'} верно</p>}</div><button type="button" aria-label="Закрыть ответы" onClick={onClose}><X size={20} /></button></header>
      {reviewing && reviewId ? <Suspense fallback={<p role="status">Открываем проверку…</p>}><ReviewPanel embedded initialReviewId={reviewId} onClose={() => setReviewing(false)} onCompleted={() => { onCompleted?.(); onClose() }} /></Suspense> : <>
      {reviewId && data?.status === 'pending_review' && <button type="button" className="primary attempt-claim-button" onClick={() => setReviewing(true)}>{data.review_status === 'claimed' ? 'Продолжить проверку' : 'Взять в работу'}</button>}
      {error && <p role="alert" className="error">{error}</p>}
      {!data && !error && <p role="status">Загружаем ответы…</p>}
      {data?.questions.map((question, index) => <article key={question.id} className="attempt-answer-question">
        <h3><span>{index + 1}</span>{question.prompt}</h3>
        {question.kind === 'free_text' ? <div className="attempt-answer-free">{question.answer?.text || 'Ответ пока не отправлен'}</div>
          : <ul>{question.options.map(option => { const selected = question.answer?.option_ids?.includes(option.id); const correct = question.correct_option_ids.includes(option.id); return <li key={option.id} data-selected={Boolean(selected)} data-correct={correct}>
            <span>{selected ? correct ? <CheckCircle2 size={17} /> : <CircleX size={17} /> : correct ? <CheckCircle2 size={17} /> : null}</span><b>{option.text}</b>{selected && <small>Выбран сотрудником</small>}{correct && !selected && <small>Правильный ответ</small>}</li> })}</ul>}
        {question.is_correct !== null && <p className={question.is_correct ? 'answer-correct' : 'answer-incorrect'}>{question.is_correct ? 'Верно' : 'Неверно'}</p>}
      </article>)}
      </>}
    </section>
  </div>
}
