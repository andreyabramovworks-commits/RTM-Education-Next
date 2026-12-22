import { useEffect, useLayoutEffect, useState } from 'react'
import { BookOpenCheck, X } from 'lucide-react'

type Step = { title: string; body: string; target?: string; inputValue?: string; mode?: 'intro' | 'observe' | 'tap' | 'read' | 'answer' | 'input' | 'done' }
const steps: Step[] = [
  { title: 'Рабочие знания — под рукой', body: 'Привет! Здесь вы найдёте нужные материалы, пройдёте обучение и увидите важные изменения. Не придётся искать по чатам, что читать и где посмотреть результат. Давайте попробуем вместе — займёт всего несколько минут.', mode: 'intro' },
  { title: 'Сначала — обучение', body: 'Вы уже в разделе «Обучение». Здесь находятся назначенные вам курсы и изменения документов. Сейчас коротко посмотрим остальные разделы.', target: 'header nav[aria-label="Разделы"] button:nth-child(1)', mode: 'observe' },
  { title: 'Откройте Базу знаний', body: 'Нажмите вкладку «База знаний» сверху. Там можно найти документы и полезные материалы для работы.', target: 'header nav[aria-label="Разделы"] button:nth-child(2)', mode: 'tap' },
  { title: 'Посмотрите Базу знаний', body: 'Документы и полезные материалы собраны в папках. Позже вы сами попробуете поиск и откроете статью.', mode: 'observe', target: '.knowledge-explorer-title' },
  { title: 'Теперь — Профиль', body: 'В Базе знаний материалы разложены по папкам, есть поиск. Нажмите «Профиль» — там собраны ваши результаты.', target: 'header nav[aria-label="Разделы"] button:nth-child(3)', mode: 'tap' },
  { title: 'Посмотрите Профиль', body: 'Здесь видны ваши баллы, завершённые задания и обучение, которое ещё идёт.', mode: 'observe', target: '.learner-screen h1' },
  { title: 'Вернёмся к обучению', body: 'В профиле видны пройденные задания и баллы. Нажмите «Обучение» — дальше вы сами попробуете курс и обновления.', target: 'header nav[aria-label="Разделы"] button:nth-child(1)', mode: 'tap' },
  { title: 'Курсы и обновления', body: 'Здесь два вида заданий. Курсы помогают освоить новое, а обновления показывают, что изменилось в знакомых документах. Сначала пройдём короткий курс; к обновлениям вернёмся после него.', target: '.learner-main .tabs', mode: 'observe' },
  { title: 'Ваше обучение', body: 'Здесь появляются задания, которые вам нужно пройти. Начнём с небольшого курса. Нажмите на учебный курс.', target: '[data-onboarding="course-row"]', mode: 'tap' },
  { title: 'Откройте курс', body: 'Нажмите «Начать обучение». Внутри вы увидите статью и короткую проверку.', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Прочитайте статью', body: 'Нажмите на первый материал. В обычном курсе его нужно изучить внимательно.', target: '[data-onboarding="course-article-item"]', mode: 'tap' },
  { title: 'Посмотрите материал', body: 'Бегло пролистайте статью: сейчас достаточно увидеть, как устроены текст, картинки и видео. Запоминать всё не нужно. Затем нажмите «Далее».', mode: 'read' },
  { title: 'Подтвердите чтение', body: 'Когда материал изучен, нажмите «Ознакомился». Так приложение сохранит, что вы его прошли.', target: '[data-onboarding="acknowledge-course"]', mode: 'tap' },
  { title: 'Перейдите к проверке', body: 'Теперь сами откройте следующий материал — короткий тест.', target: '[data-onboarding="course-test-item"]', mode: 'tap' },
  { title: 'Начните тест', body: 'Нажмите «Начать тест». В нём есть вопросы с одним ответом, несколькими ответами и коротким ответом своими словами.', target: '[data-onboarding="start-test"]', mode: 'tap' },
  { title: 'Ваш первый тест', body: 'Ответьте на вопросы в своём темпе и отправьте ответы. Здесь можно пробовать снова — это учебная проверка.', mode: 'answer' },
  { title: 'Вернитесь к программе', body: 'После результата нажмите «Назад», чтобы увидеть программу курса.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Вернитесь к обучению', body: 'Нажмите «Назад», чтобы увидеть другие задания.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Что такое обновления', body: 'Курс помогает изучить новое. А здесь показывают изменения в документах, с которыми вы уже знакомы. Нажмите «Обновления».', target: '.learner-main .tabs button:nth-child(2)', mode: 'tap' },
  { title: 'Первое изменение', body: 'Откройте первое учебное обновление. В нём чтение подтверждается одной кнопкой.', target: '[data-onboarding="revision-one-row"]', mode: 'tap' },
  { title: 'Начните ознакомление', body: 'Нажмите «Начать обучение», чтобы открыть новую редакцию документа.', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Что поменялось', body: 'Эта плашка коротко объясняет, что изменилось в документе. Посмотрите на неё и нажмите «Далее».', target: '.learning-revision-description', mode: 'read' },
  { title: 'Посмотрите новую редакцию', body: 'Теперь бегло пролистайте сам документ. В обычной работе его стоит прочитать внимательно.', mode: 'read' },
  { title: 'Подтвердите изменение', body: 'Нажмите «Ознакомился». Приложение сохранит подтверждение именно для этой редакции.', target: '[data-onboarding="acknowledge-revision"]', mode: 'tap' },
  { title: 'Вернитесь к списку', body: 'Нажмите «Назад». Посмотрим другой способ подтверждения.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Следующее изменение', body: 'Откройте второе учебное обновление. Здесь после чтения будет один вопрос.', target: '[data-onboarding="revision-two-row"]', mode: 'tap' },
  { title: 'Откройте редакцию', body: 'Нажмите «Начать обучение».', target: '[data-onboarding="start-assignment"]', mode: 'tap' },
  { title: 'Что изменилось на этот раз', body: 'В этой плашке описаны изменения второй редакции. Посмотрите на неё и нажмите «Далее».', target: '.learning-revision-description', mode: 'read' },
  { title: 'Пролистайте документ', body: 'Бегло посмотрите новую редакцию документа. Затем подтвердите чтение.', mode: 'read' },
  { title: 'Подтвердите чтение', body: 'Нажмите «Ознакомился». После этого откроется короткий тест по изменению.', target: '[data-onboarding="acknowledge-revision"]', mode: 'tap' },
  { title: 'Начните проверку', body: 'Нажмите «Начать тест».', target: '[data-onboarding="start-test"]', mode: 'tap' },
  { title: 'Ответьте на вопрос', body: 'Выберите ответ и отправьте его. Результат появится здесь же.', mode: 'answer' },
  { title: 'К списку заданий', body: 'Посмотрите результат и вернитесь к обучению.', target: '.learning-topline button', mode: 'tap' },
  { title: 'Найдём рабочий документ', body: 'Теперь попробуем поиск. Нажмите «База знаний».', target: 'header nav[aria-label="Разделы"] button:nth-child(2)', mode: 'tap' },
  { title: 'Где искать', body: 'Сначала поиск действует в открытой папке. Нажмите «Эта папка», чтобы искать сразу по всей доступной вам Базе знаний.', target: '[data-onboarding="knowledge-search-scope"]', mode: 'tap' },
  { title: 'Введите название', body: 'В строке поиска напишите «Инструкция Монтажника и Бригадира». Результаты появятся ниже.', target: '[data-onboarding="knowledge-search-input"]', mode: 'input' },
  { title: 'Откройте статью', body: 'Нажмите на найденную статью. Так можно открыть любой доступный вам материал.', target: '[data-onboarding="knowledge-target-article"]', mode: 'tap' },
  { title: 'Посмотрите документ', body: 'В этой статье встроен Google документ: его можно читать прямо здесь. Бегло пролистайте страницу — сейчас не нужно вчитываться. Затем нажмите «Далее».', mode: 'read' },
  { title: 'Вернитесь к поиску', body: 'Нажмите «Назад». Вы можете снова искать по всей базе или переключить поиск на текущую папку.', target: '.knowledge-article-topbar button', mode: 'tap' },
  { title: 'Поиск в папке', body: 'Нажмите «Вся база», чтобы искать только в этой папке.', target: '[data-onboarding="knowledge-search-scope"]', mode: 'tap' },
  { title: 'Очистите поиск', body: 'Удалите название из строки поиска. Тогда снова появятся папки.', target: '[data-onboarding="knowledge-search-input"]', inputValue: '', mode: 'input' },
  { title: 'Папки тоже открываются', body: 'Нажмите на любую папку, чтобы посмотреть её материалы. Для поиска по всем папкам переключатель всегда рядом со строкой поиска.', target: '.knowledge-object[data-knowledge-type="folder"]', mode: 'tap' },
  { title: 'Ваши результаты', body: 'И напоследок — нажмите «Профиль».', target: 'header nav[aria-label="Разделы"] button:nth-child(3)', mode: 'tap' },
  { title: 'Ваш прогресс', body: 'Эти карточки показывают баллы за тесты, завершённые задания и то, что ещё в работе.', target: '.profile-metrics', mode: 'observe' },
  { title: 'Последние награды', body: 'Ниже — результаты конкретных тестов и начисленные за них баллы. Сюда можно вернуться в любой момент.', target: '.profile-rewards', mode: 'observe' },
  { title: 'Теперь вы знаете главное', body: 'В профиле видны баллы и ваши результаты. Учебные примеры не влияют на обычную статистику. Если захотите повторить подсказки, нажмите «?» рядом с названием приложения.', mode: 'done' },
]

export default function MobileOnboarding({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [ready, setReady] = useState(false)
  const [pressing, setPressing] = useState(false)
  const [furthest, setFurthest] = useState(0)
  const mobile = window.matchMedia('(max-width:760px)').matches
  const current = steps[step]
  const advance = () => { setReady(false); setPressing(false); setStep(value => { const next = Math.min(steps.length - 1, value + 1); setFurthest(old => Math.max(old, next)); return next }) }
  const back = () => { setPressing(false); setStep(value => Math.max(0, value - 1)) }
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
      const next = target?.getBoundingClientRect() ?? null
      setRect(previous => !next && !previous ? previous : next && previous &&
        Math.abs(next.top - previous.top) < .75 && Math.abs(next.left - previous.left) < .75 &&
        Math.abs(next.width - previous.width) < .75 && Math.abs(next.height - previous.height) < .75 ? previous : next)
      if (current.mode === 'answer') setReady(!!document.querySelector('.test-outcome'))
      if (current.mode === 'input') {
        const value = (document.querySelector(current.target ?? '') as HTMLInputElement | null)?.value ?? null
        setReady(value !== null && (current.inputValue === '' ? value === '' : value.toLocaleLowerCase('ru').includes('монтажника')))
      }
    }
    update()
    const interval = window.setInterval(update, 120)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.clearInterval(interval); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [step, mobile, current])
  useLayoutEffect(() => {
    if (current.mode !== 'tap' || !current.target) return
    const targetSelector = current.target
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest?.(targetSelector)) window.setTimeout(advance, 0)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [step, current])
  useEffect(() => {
    const guard = (event: MouseEvent) => {
      const element = event.target as Element
      if (element.closest?.('.onboarding-card,.onboarding-desktop,.app-dialog-overlay')) return
      const allowed = current.mode === 'tap' ? current.target && element.closest?.(current.target)
        : current.mode === 'input' ? current.target && element.closest?.(current.target)
        : current.mode === 'answer' ? element.closest?.('.test-attempt') : false
      if (!allowed) { event.preventDefault(); event.stopImmediatePropagation() }
    }
    document.addEventListener('click', guard, true)
    return () => document.removeEventListener('click', guard, true)
  }, [current])
  useEffect(() => {
    if (!current.body.includes('короткий тест по изменению')) return
    const timer = window.setInterval(() => {
      if (!document.querySelector('[data-onboarding="acknowledge-revision"]') &&
        document.querySelector('.learning-revision[data-onboarding="revision-two"] .test-attempt')) advance()
    }, 350)
    return () => window.clearInterval(timer)
  }, [current])
  useEffect(() => {
    if (current.mode !== 'tap' || !current.target) return
    const targetSelector = current.target
    const onPress = (event: PointerEvent) => {
      if ((event.target as Element).closest?.(targetSelector)) setPressing(true)
    }
    const onRelease = () => setPressing(false)
    document.addEventListener('pointerdown', onPress, true)
    document.addEventListener('pointerup', onRelease, true)
    document.addEventListener('pointercancel', onRelease, true)
    return () => {
      document.removeEventListener('pointerdown', onPress, true)
      document.removeEventListener('pointerup', onRelease, true)
      document.removeEventListener('pointercancel', onRelease, true)
    }
  }, [current])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  if (!mobile) return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением"><div className="onboarding-desktop"><BookOpenCheck size={28} /><h2>Знакомство с приложением</h2><p>Пошаговое знакомство доступно на телефоне.</p><button onClick={onClose}>Закрыть</button></div></div>
  const spotlight = rect && rect.width > 0 && rect.height > 0 && (current.mode === 'tap' || current.mode === 'observe' || current.mode === 'input' || current.mode === 'read')
  const below = spotlight && rect.bottom + 225 < window.innerHeight
  const cardTop = spotlight ? below ? rect.bottom + 12 : Math.max(12, rect.top - 265) : undefined
  return <div className={`onboarding-overlay${current.mode === 'read' || current.mode === 'answer' ? ' is-practice' : ''}`} role="region" aria-label="Подсказка по приложению">
    <div className={`onboarding-dim${spotlight ? ' has-spotlight' : ''}`} />
    {spotlight && <div className={`onboarding-spotlight${pressing ? ' is-pressing' : ''}`} style={{ left: Math.max(7, rect.left - 5), top: Math.max(7, rect.top - 5), width: Math.min(window.innerWidth - 14, rect.width + 10), height: Math.min(window.innerHeight - 14, rect.height + 10) }} />}
    <section className={`onboarding-card${current.mode === 'intro' || current.mode === 'done' ? ' is-welcome' : ''}${current.mode === 'read' || current.mode === 'answer' ? ' is-practice' : ''}${current.mode === 'answer' ? ' is-answer' : ''}${spotlight ? ' is-highlighted' : ''}`} style={cardTop === undefined ? undefined : { top: cardTop }}>
      <button className="onboarding-close" aria-label="Закрыть знакомство" onClick={onClose}><X size={18} /></button>
      {step === 0 && <span className="onboarding-welcome-mark" aria-hidden="true"><BookOpenCheck size={24} /></span>}
      <span className="onboarding-progress">Шаг {step + 1} из {steps.length}</span><span className="onboarding-progress-track" aria-hidden="true"><span style={{ width: `${(step + 1) / steps.length * 100}%` }} /></span><div key={step} className="onboarding-copy"><h2>{current.mode === 'answer' && ready ? 'Ответы отправлены' : current.title}</h2><p>{current.mode === 'answer' && ready ? 'Результат уже на экране. Посмотрите его и продолжайте знакомство с приложением.' : current.body}</p></div>
      <div className="onboarding-actions"><button type="button" disabled={step === 0} onClick={back}>Назад</button>{(current.mode !== 'tap' || step < furthest) && <button className="primary" type="button" disabled={step >= furthest && (current.mode === 'answer' || current.mode === 'input') && !ready} onClick={current.mode === 'done' ? onClose : advance}>{current.mode === 'done' ? 'Готово' : current.mode === 'input' && current.inputValue !== '' ? 'Искать' : 'Далее'}</button>}</div>
    </section>
  </div>
}
