import { useEffect, useState } from 'react'
import { Award, BookOpenCheck, ClipboardList, Medal, CircleHelp } from 'lucide-react'
import LearnerLoading from './LearnerLoading'

type Reward = { id: string; test_title: string; points: number; awarded_at: string }
type Profile = { name: string; position?: string | null; photo_url?: string | null; points: number; completed_assignments?: number; active_assignments?: number; rewards: Reward[] }

export default function ProfilePanel({ onOpenOnboarding }: { onOpenOnboarding?: () => void }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/education-next/api/my/profile', { credentials: 'include' })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 401
          ? 'Сессия закончилась. Откройте приложение из Битрикс24 заново.'
          : `Не удалось загрузить профиль (${response.status}).`)
        return response.json() as Promise<Profile>
      })
      .then(data => { if (active) setProfile(data) })
      .catch(cause => { if (active) setError((cause as Error).message) })
    return () => { active = false }
  }, [])

  const initials = profile?.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('ru-RU')
  return <div className="profile-page">
    <h1>Профиль</h1>
    {error && <div role="alert" className="error">{error}</div>}
    {!profile && !error && <LearnerLoading label="Загружаем профиль" />}
    {profile && <>
      <section className="profile-hero" aria-label="Данные сотрудника">
        <div className="profile-avatar" aria-hidden="true">{profile.photo_url && !photoError ? <img src={profile.photo_url} alt="" onError={() => setPhotoError(true)} /> : initials}</div>
        <div className="profile-identity"><span>Мой профиль</span><h2>{profile.name}</h2>{profile.position && <p>{profile.position}</p>}</div>
      </section>
      <div className="profile-metrics" aria-label="Мои результаты">
        <div className="profile-metric"><Medal size={21} aria-hidden="true" /><span>Баллы за тесты</span><strong>{profile.points}</strong></div>
        <div className="profile-metric"><BookOpenCheck size={21} aria-hidden="true" /><span>Завершено назначений</span><strong>{profile.completed_assignments ?? 0}</strong></div>
        <div className="profile-metric"><ClipboardList size={21} aria-hidden="true" /><span>В обучении</span><strong>{profile.active_assignments ?? 0}</strong></div>
      </div>
      <section className="profile-rewards"><div className="profile-section-head"><Award size={21} aria-hidden="true" /><h2>Последние награды</h2><p>Баллы начисляются один раз за сданный тест в каждом назначении.</p></div>
        {profile.rewards.length ? <ul>{profile.rewards.map(reward => <li key={reward.id}><div><strong>{reward.test_title}</strong><time dateTime={reward.awarded_at}>{new Date(reward.awarded_at).toLocaleDateString('ru-RU')}</time></div><span className="profile-reward-points">+{reward.points} баллов</span></li>)}</ul> : <p className="profile-empty">Пока нет сданных тестов с наградой.</p>}
      </section>
      {onOpenOnboarding && <button className="onboarding-replay" type="button" onClick={onOpenOnboarding}><CircleHelp size={20} aria-hidden="true" /><span><b>Как пользоваться приложением</b><small>Короткое знакомство с разделами</small></span></button>}
    </>}
  </div>
}
