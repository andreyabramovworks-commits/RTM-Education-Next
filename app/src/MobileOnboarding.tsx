import { useEffect, useRef, useState } from 'react'
import { BookOpenCheck, X } from 'lucide-react'

type Step = { title: string; body: string; target?: string; mode?: 'intro' | 'tap' | 'read' | 'answer' | 'done' }
const steps: Step[] = [
  { title: 'Добро пожаловать!', body: 'В РТМ Обучении собраны материалы для работы. Здесь удобно узнать новое, увидеть изменения в документах и быстро найти нужную информацию. Сейчас попробуем всё на учебных примерах.', mode: 'intro' },
  { title: 'Ваше обучение', body: 'Здесь появляются задания, которые вам нужно пройти. Начнём с небольшого курса. Нажмите на учебный курс.', target: '[data-onboarding="course-row"]', mode: 'tap' },
  { title: 'Откройте курс', body: 'Нажмите «Начать обучение». Внутри вы увидите статью и короткую проверку.', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Прочитайте статью', body: 'Нажмите на первый материал. В обычном курсе его нужно изучить внимательно.', target: '[data-onboarding="course-article-item"]', mode: 'tap' },
  { title: 'Посмотрите материал', body: 'Бегло пролистайте статью: сейчас достаточно увидеть, как устроены текст, картинки и видео. Запоминать всё не нужно. Затем нажмите «Далее».', mode: 'read' },
  { title: 'Подтвердите чтение', body: 'Когда материал изучен, нажмите «Ознакомился». Так приложение сохранит, что вы его прошли.', target: '[data-onboarding="acknowledge-course"]', mode: 'tap' },
  { title: 'Перейдите к проверке', body: 'Теперь сами откройте следующий материал — короткий тест.', target: '[data-onboarding="course-test-item"]', mode: 'tap' },
  { title: 'Начните тест', body: 'Нажмите «Начать тест». В нём есть вопросы с одним ответом, несколькими ответами и коротким ответом своими словами.', target: '[data-onboarding="start-test"]', mode: 'tap' },
  { title: 'Ответьте сами', body: 'Выберите ответы и нажмите «Отправить ответы». Ошибиться не страшно: это учебный пример, попыток достаточно.', mode: 'answer' },
  { title: 'Вернитесь к программе', body: 'После отправки появится результат или сообщение о проверке ответа. Нажмите «К программе».', target: '.learning-topline button', mode: 'tap' },
  { title: 'Вернитесь к обучению', body: 'Нажмите «К обучению», чтобы увидеть другие задания.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Что такое обновления', body: 'Курс помогает изучить новое. А здесь показывают изменения в документах, с которыми вы уже знакомы. Нажмите «Обновления».', target: '.learner-main .tabs button:nth-child(2)', mode: 'tap' },
  { title: 'Первое изменение', body: 'Откройте первое учебное обновление. В нём чтение подтверждается одной кнопкой.', target: '[data-onboarding="revision-one-row"]', mode: 'tap' },
  { title: 'Начните ознакомление', body: 'Нажмите «Начать обучение», чтобы открыть новую редакцию документа.', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Что поменялось', body: 'Вверху коротко написано, что изменилось. Бегло посмотрите текст ниже и нажмите «Далее».', mode: 'read' },
  { title: 'Подтвердите изменение', body: 'Нажмите «Ознакомился». Приложение сохранит подтверждение именно для этой редакции.', target: '[data-onboarding="acknowledge-revision"]', mode: 'tap' },
  { title: 'Вернитесь к списку', body: 'Нажмите «К обучению». Посмотрим другой способ подтверждения.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Следующее изменение', body: 'Откройте второе учебное обновление. Здесь после чтения будет один вопрос.', target: '[data-onboarding="revision-two-row"]', mode: 'tap' },
  { title: 'Откройте редакцию', body: 'Нажмите «Начать обучение».', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Посмотрите изменения', body: 'Бегло пролистайте текст. Сейчас важно увидеть, где объясняют изменения. Затем нажмите «Далее».', mode: 'read' },
  { title: 'Подтвердите чтение', body: 'Нажмите «Ознакомился». После этого откроется короткий тест по изменению.', target: '[data-onboarding="acknowledge-revision"]', mode: 'tap' },
  { title: 'Начните проверку', body: 'Нажмите «Начать тест».', target: '[data-onboarding="start-test"]', mode: 'tap' },
  { title: 'Ответьте на вопрос', body: 'Выберите ответ и отправьте его. Результат появится здесь же.', mode: 'answer' },
  { title: 'К списку заданий', body: 'Посмотрите результат и вернитесь к обучению.', target: '.learning-topline button', mode: 'tap' },
  { title: 'База знаний', body: 'Нажмите «База знаний» наверху. Там можно найти документы, видео и рабочие инструменты, нужные для вашей работы.', target: 'header nav[aria-label="Разделы"] button:nth-child(2)', mode: 'tap' },
  { title: 'Найдите материал', body: 'Материалы разложены по папкам. Когда понадобится что-то конкретное, воспользуйтесь поиском. Теперь нажмите «Профиль».', target: 'header nav[aria-label="Разделы"] button:nth-child(3)', mode: 'tap' },
  { title: 'Ваши результаты', body: 'Здесь видны ваши баллы и пройденные задания. Учебные примеры не влияют на обычную статистику. К подсказкам можно вернуться кнопкой «?» рядом с названием приложения.', mode: 'done' },
]

export default function MobileOnboarding({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [ready, setReady] = useState(false)
  const timer = useRef<number | null>(null)
  const mobile = window.matchMedia('(max-width:760px)').matches
  const current = steps[step]
  const advance = () => { setReady(false); setStep(value => Math.min(steps.length - 1, value + 1)) }
  useEffect(() => {
    if (!mobile) return
    let scrolled = false
    const update = () => {
      const target = current.target ? document.querySelector(current.target) : null
      if (target && !scrolled) {
        const box = target.getBoundingClientRect()
        if (box.top < 105 || box.bottom > window.innerHeight - 185) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        scrolled = true
      }
      setRect(target?.getBoundingClientRect() ?? null)
      if (current.mode === 'answer') setReady(!!document.querySelector('.test-outcome'))
    }
    update()
    const interval = window.setInterval(update, 120)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.clearInterval(interval); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [step, mobile, current])
  useEffect(() => {
    if (current.mode !== 'tap' || !current.target) return
    const targetSelector = current.target
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest?.(targetSelector)) {
        if (timer.current) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(advance, 560)
      }
    }
    document.addEventListener('click', onClick, true)
    return () => { document.removeEventListener('click', onClick, true); if (timer.current) window.clearTimeout(timer.current) }
  }, [step, current])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  if (!mobile) return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением"><div className="onboarding-desktop"><BookOpenCheck size={28} /><h2>Знакомство с приложением</h2><p>Пошаговое знакомство доступно на телефоне.</p><button onClick={onClose}>Закрыть</button></div></div>
  const spotlight = rect && rect.width > 0 && rect.height > 0 && current.mode === 'tap'
  const below = spotlight && rect.bottom + 225 < window.innerHeight
  const cardTop = spotlight ? below ? rect.bottom + 12 : Math.max(12, rect.top - 210) : undefined
  return <div className={`onboarding-overlay${current.mode === 'read' || current.mode === 'answer' ? ' is-practice' : ''}`} role="region" aria-label="Подсказка по приложению">
    <div className={`onboarding-dim${spotlight ? ' has-spotlight' : ''}`} />
    {spotlight && <div className="onboarding-spotlight" style={{ left: Math.max(7, rect.left - 5), top: Math.max(7, rect.top - 5), width: Math.min(window.innerWidth - 14, rect.width + 10), height: Math.min(window.innerHeight - 14, rect.height + 10) }} />}
    <section key={step} className={`onboarding-card${current.mode === 'intro' || current.mode === 'done' ? ' is-welcome' : ''}${current.mode === 'read' || current.mode === 'answer' ? ' is-practice' : ''}`} style={cardTop === undefined ? undefined : { top: cardTop }}>
      <button className="onboarding-close" aria-label="Закрыть знакомство" onClick={onClose}><X size={18} /></button>
      <span className="onboarding-progress">Шаг {step + 1} из {steps.length}</span><h2>{current.title}</h2><p>{current.body}</p>
      <div className="onboarding-actions"><button type="button" onClick={onClose}>Закрыть</button>{current.mode !== 'tap' && <button className="primary" type="button" disabled={current.mode === 'answer' && !ready} onClick={current.mode === 'done' ? onClose : advance}>{current.mode === 'done' ? 'Готово' : current.mode === 'answer' ? ready ? 'Продолжить' : 'Ждём ответов' : 'Далее'}</button>}</div>
    </section>
  </div>
}
