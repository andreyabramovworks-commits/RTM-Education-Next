import { useEffect, useState } from 'react'
import { ArrowRight, BookOpenCheck, X } from 'lucide-react'

type Page = 'learning' | 'knowledge' | 'profile'
const steps: { target: string; title: string; body: string; page: Page }[] = [
  { target: '', title: 'Добро пожаловать в РТМ Обучение', body: 'За минуту покажем, где найти назначенные материалы и свои результаты.', page: 'learning' },
  { target: '[aria-label="Разделы"]', title: 'Три раздела', body: 'Обучение — ваши назначения. База знаний — рабочие материалы. Профиль — результаты.', page: 'learning' },
  { target: '.learner-main .tabs', title: 'Курсы и обновления', body: 'В курсах изучают новое. В обновлениях читают изменения в уже знакомых документах.', page: 'learning' },
  { target: '.knowledge-search', title: 'База знаний', body: 'Здесь можно найти документы, видео и рабочие инструменты для вашей должности.', page: 'knowledge' },
  { target: '.profile-metrics', title: 'Ваши результаты', body: 'Здесь видны завершённые назначения, обучение в работе и баллы за тесты.', page: 'profile' },
]

export default function MobileOnboarding({ onClose, navigate }: { onClose: () => void; navigate: (page: Page) => void }) {
  const [step, setStep] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width:760px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width:760px)')
    const update = () => setMobile(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!mobile) return
    navigate(steps[step].page)
    const update = () => {
      const target = steps[step].target ? document.querySelector(steps[step].target) : null
      setRect(target?.getBoundingClientRect() ?? null)
    }
    update()
    const timer = window.setInterval(update, 180)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { window.clearInterval(timer); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [step, mobile, navigate])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  if (!mobile) return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением"><div className="onboarding-desktop"><BookOpenCheck size={28} /><h2>Знакомство с приложением</h2><p>Пошаговый показ доступен на телефоне.</p><button onClick={onClose}>Закрыть</button></div></div>
  const spotlight = rect && rect.width > 0 && rect.height > 0 && step > 0
  const top = spotlight ? Math.min(window.innerHeight - 225, Math.max(16, rect.bottom + 18)) : undefined
  return <div className="onboarding-overlay" role="dialog" aria-modal="true" aria-label="Знакомство с приложением">
    <div className={`onboarding-dim${spotlight ? ' has-spotlight' : ''}`} />
    {spotlight && <div className="onboarding-spotlight" style={{ left: Math.max(7, rect.left - 6), top: Math.max(7, rect.top - 6), width: Math.min(window.innerWidth - 14, rect.width + 12), height: rect.height + 12 }} />}
    <section className={`onboarding-card${step === 0 ? ' is-welcome' : ''}`} style={top === undefined ? undefined : { top }}>
      <button className="onboarding-close" aria-label="Закрыть знакомство" onClick={onClose}><X size={18} /></button>
      <span className="onboarding-progress">{step + 1} из {steps.length}</span><h2>{steps[step].title}</h2><p>{steps[step].body}</p>
      <div className="onboarding-actions"><button type="button" onClick={onClose}>Пропустить</button><button className="primary" type="button" onClick={() => step === steps.length - 1 ? (navigate('learning'), onClose()) : setStep(value => value + 1)}>{step === steps.length - 1 ? 'Начать работу' : 'Далее'}<ArrowRight size={16} /></button></div>
    </section>
  </div>
}
