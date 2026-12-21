import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpenCheck, X } from 'lucide-react'

type Step = { scene: string; target?: string; title: string; body: ReactNode }
const steps: Step[] = [
  { scene: 'courses', title: 'Давайте знакомиться', body: <>Коротко покажем приложение и учебные материалы. Экскурсия ничего не отмечает пройденным.</> },
  { scene: 'courses', target: 'header nav[aria-label="Разделы"] button:nth-child(1)', title: 'Обучение', body: <>Здесь находятся ваши назначения. Начнём с <strong>курсов</strong>.</> },
  { scene: 'courses', target: '.learner-main .tabs button:nth-child(1)', title: 'Курсы', body: <>Курсы помогают изучить что-то новое. В каждом есть программа с материалами и проверкой знаний.</> },
  { scene: 'courses', target: '[data-onboarding="course-row"]', title: 'Учебный курс', body: <>Откройте курс, чтобы увидеть его программу. Это учебный пример, доступный во время экскурсии.</> },
  { scene: 'course-detail', target: '[data-onboarding="course-detail"] .learning-item:first-of-type', title: 'Программа курса', body: <>Сначала прочитайте статью, затем переходите к тесту. В настоящем прохождении прогресс сохранится.</> },
  { scene: 'course-article', target: '[data-onboarding="course-article"] .article-page h1', title: 'Статья', body: <>В статье есть короткие объяснения, снимки экранов и видео. После чтения подтвердите ознакомление.</> },
  { scene: 'course-test', target: '[data-onboarding="course-test"]', title: 'Тест курса', body: <>Здесь встречаются вопросы с одним ответом, несколькими ответами и свободный ответ. Попытка начнётся только по вашему нажатию.</> },
  { scene: 'updates', target: '.learner-main .tabs button:nth-child(2)', title: 'Обновления', body: <>Здесь показывают, что изменилось в уже изученных документах. Откроем два способа подтверждения.</> },
  { scene: 'updates', target: '[data-onboarding="revision-one-row"]', title: 'Первое обновление', body: <>В первой редакции достаточно прочитать изменение и нажать <strong>«Ознакомился»</strong>.</> },
  { scene: 'revision-one', target: '[data-onboarding="revision-one"] .learning-revision-description', title: 'Что изменилось', body: <>Описание перед статьёй подсказывает суть редакции. Ниже расположен её текст.</> },
  { scene: 'updates', target: '[data-onboarding="revision-two-row"]', title: 'Второе обновление', body: <>У этой же статьи есть следующая редакция. Теперь после чтения предусмотрен короткий тест.</> },
  { scene: 'revision-two', target: '[data-onboarding="revision-two"] .learning-revision-description', title: 'Подтверждение тестом', body: <>Прочитайте, что изменилось, подтвердите чтение и ответьте на один вопрос. Во время экскурсии ответы не отправляются.</> },
  { scene: 'courses', target: 'header nav[aria-label="Разделы"] button:nth-child(2)', title: 'База знаний', body: <>Теперь нажмём вкладку <strong>«База знаний»</strong> в верхнем меню.</> },
  { scene: 'knowledge', target: '.knowledge-search', title: 'Поиск материалов', body: <>Здесь можно найти документы, видео и рабочие инструменты для вашей должности — через папки или поиск.</> },
  { scene: 'knowledge', target: 'header nav[aria-label="Разделы"] button:nth-child(3)', title: 'Профиль', body: <>И наконец откроем <strong>«Профиль»</strong> в верхнем меню.</> },
  { scene: 'profile', target: '.profile-metrics', title: 'Ваши результаты', body: <>В профиле видны баллы, завершённые назначения и обучение в работе.</> },
  { scene: 'profile', title: 'Готово!', body: <>К экскурсии можно вернуться кнопкой <strong>«?»</strong> рядом с логотипом.</> },
]

export default function MobileOnboarding({ onClose, onSceneChange }: { onClose: () => void; onSceneChange: (scene: string) => void }) {
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [pressing, setPressing] = useState(false)
  const nextTimer = useRef<number | null>(null)
  const mobile = window.matchMedia('(max-width:760px)').matches
  useEffect(() => {
    if (!mobile) return
    onSceneChange(steps[step].scene)
    let scrolled = false
    const update = () => {
      const target = steps[step].target ? document.querySelector(steps[step].target) : null
      if (target && !scrolled) {
        const bounds = target.getBoundingClientRect()
        if (bounds.top < 105 || bounds.top > window.innerHeight - 190) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        scrolled = true
      }
      setRect(target?.getBoundingClientRect() ?? null)
    }
    update()
    const timer = window.setInterval(update, 100)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.clearInterval(timer); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [step, mobile, onSceneChange])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); if (nextTimer.current) window.clearTimeout(nextTimer.current) }
  }, [onClose])
  const advance = () => {
    if (pressing) return
    if (step === steps.length - 1) { onClose(); return }
    setPressing(true)
    nextTimer.current = window.setTimeout(() => { setRect(null); setStep(value => value + 1); setPressing(false) }, 260)
  }
  if (!mobile) return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением"><div className="onboarding-desktop"><BookOpenCheck size={28} /><h2>Знакомство с приложением</h2><p>Пошаговый показ доступен на телефоне.</p><button onClick={onClose}>Закрыть</button></div></div>
  const spotlight = rect && rect.width > 0 && rect.height > 0 && !!steps[step].target
  const below = spotlight && rect.bottom + 225 < window.innerHeight
  const cardTop = spotlight ? below ? rect.bottom + 16 : Math.max(12, rect.top - 210) : undefined
  return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением">
    <div className={`onboarding-dim${spotlight ? ' has-spotlight' : ''}`} />
    {spotlight && <div className={`onboarding-spotlight${pressing ? ' is-pressing' : ''}`} style={{ left: Math.max(7, rect.left - 5), top: Math.max(7, rect.top - 5), width: Math.min(window.innerWidth - 14, rect.width + 10), height: Math.min(window.innerHeight - 14, rect.height + 10) }} />}
    <section key={step} className={`onboarding-card${!spotlight ? ' is-welcome' : ''}`} style={cardTop === undefined ? undefined : { top: cardTop }}>
      <button className="onboarding-close" aria-label="Закрыть знакомство" onClick={onClose}><X size={18} /></button>
      <span className="onboarding-progress">{step + 1} из {steps.length}</span><h2>{steps[step].title}</h2><p>{steps[step].body}</p>
      <div className="onboarding-actions"><button type="button" onClick={onClose}>Закрыть</button><button className="primary" type="button" disabled={pressing} onClick={advance}>{step === steps.length - 1 ? 'Завершить' : 'Далее'}</button></div>
    </section>
  </div>
}
