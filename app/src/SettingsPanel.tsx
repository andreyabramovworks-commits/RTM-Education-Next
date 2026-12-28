import { useEffect, useState } from 'react'
import { Map, Network, ExternalLink } from 'lucide-react'
import './SettingsPanel.css'
import { mapTopics } from './ProjectMapGuide'

type Status = {
  bitrix: { client_id_configured: boolean; installed: boolean; client_secret_configured: boolean; notification_scope_verified: boolean }
  google: { credentials_present: boolean; server_access_verified: boolean }
  delivery: { pending: number; retry: number; failed: number; uncertain: number }
}

export default function SettingsPanel() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [mapView, setMapView] = useState<'architecture' | 'scenarios' | 'code'>('architecture')
  const [topic, setTopic] = useState(0)
  const [query, setQuery] = useState('')
  const [focus, setFocus] = useState('')
  const [area, , action, steps, check, source] = mapTopics[topic]
  const mapUrl = '/education-next/api/admin/settings/project-map/'
  const graphUrl = mapUrl + 'code' + (focus ? '?focus=' + encodeURIComponent(focus) : '')

  async function refresh() {
    setLoading(true); setError('')
    try {
      const response = await fetch('/education-next/api/admin/settings/status', { credentials: 'include' })
      if (!response.ok) throw new Error(`Не удалось проверить состояние интеграций (${response.status}).`)
      setStatus(await response.json() as Status)
    } catch (cause) { setError((cause as Error).message) } finally { setLoading(false) }
  }

  useEffect(() => {
    let active = true
    fetch('/education-next/api/admin/settings/status', { credentials: 'include' })
      .then(async response => {
        if (!response.ok) throw new Error(`Не удалось проверить состояние интеграций (${response.status}).`)
        return response.json() as Promise<Status>
      })
      .then(data => { if (active) setStatus(data) })
      .catch(cause => { if (active) setError((cause as Error).message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return <>
    <div className="crumb">Рабочее пространство / Настройки</div>
    <div className="heading"><div><h1>Настройки</h1><p>Состояние подключений и доставки назначений.</p></div><button onClick={() => void refresh()} disabled={loading}>Обновить состояние</button></div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading && <p role="status">Проверяем состояние…</p>}
    {status && <div className="settings-grid">
      <section className="panel"><h2>Битрикс24</h2><p>Код приложения: {status.bitrix.client_id_configured ? 'задан' : 'не задан'}</p><p>Установка и токены: {status.bitrix.installed ? 'получены' : 'не подтверждены'}</p><p>Ключ приложения на сервере: {status.bitrix.client_secret_configured ? 'задан' : 'не задан'}</p><p>Право на персональные уведомления: {status.bitrix.notification_scope_verified ? 'проверено' : 'не проверено'}</p><small>Наличие токенов не подтверждает право на отправку уведомлений. Секреты здесь не показываются.</small></section>
      <section className="panel"><h2>Google Docs</h2><p>Файл серверного доступа: {status.google.credentials_present ? 'есть' : 'не настроен'}</p><p>Чтение приватных документов: {status.google.server_access_verified ? 'проверено' : 'не проверено на реальном документе'}</p><small>Публикация редакции со встроенным документом требует доступного серверного снимка.</small></section>
      <section className="panel"><h2>Доставка</h2><p>В очереди: {status.delivery.pending}</p><p>Ожидают повтора: {status.delivery.retry}</p><p>Ошибки: {status.delivery.failed}</p><p>Требуют сверки: {status.delivery.uncertain}</p><small>Статусы отдельных задач видны в их кампаниях.</small></section>
    </div>}
    <section className="settings-map panel" aria-label="Карта приложения">
      <div className="settings-map-heading">
        <div className="settings-map-mark"><Map size={23} strokeWidth={1.8} /></div>
        <div><h2>Карта приложения</h2><p>Разделы, сервисы и связи между файлами проекта.</p></div>
      </div>
      <div className="settings-map-toolbar">
        <div className="settings-map-switch" role="group" aria-label="Вид карты">
          <button type="button" className={mapView === 'architecture' ? 'is-active' : ''} aria-pressed={mapView === 'architecture'} onClick={() => setMapView('architecture')}><Map size={16} /> Схема</button>
          <button type="button" className={mapView === 'scenarios' ? 'is-active' : ''} aria-pressed={mapView === 'scenarios'} onClick={() => setMapView('scenarios')}>Сценарии</button>
          <button type="button" className={mapView === 'code' ? 'is-active' : ''} aria-pressed={mapView === 'code'} onClick={() => setMapView('code')}><Network size={16} /> Связи кода</button>
        </div>
        {mapView !== 'scenarios' && <a className="settings-map-open" href={mapView === 'code' ? graphUrl : mapUrl + 'architecture'} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Открыть отдельно</a>}
      </div>
      {mapView !== 'code' ? <div className="settings-map-guide">
        <div>
          <input aria-label="Поиск по задачам" placeholder="Например, не видно видео" value={query} onChange={event => setQuery(event.target.value)} />
          {mapTopics.map(([label, keywords, title], index) => {
            const terms = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
            if (terms.length && !terms.some(term => term.length > 2 && `${label} ${keywords} ${title}`.toLowerCase().includes(term))) return null
            return <button key={label} type="button" aria-pressed={topic === index} onClick={() => setTopic(index)}>{label}</button>
          })}
        </div>
        <article>
          <h3>{mapView === 'architecture' ? area : action}</h3>
          <p>{steps}</p>
          <p><strong>Что проверить.</strong> {check}</p>
          <button type="button" onClick={() => { setFocus(source); setMapView('code') }}>Показать связи раздела</button>
        </article>
      </div> : <div className="settings-map-filters">
        <label>Область кода <select value={focus} onChange={event => setFocus(event.target.value)}>
          <option value="">Весь граф</option>
          {mapTopics.map(([label, , , , , file]) => <option key={file} value={file}>{label}</option>)}
        </select></label>
        <p>Пунктирные связи выведены автоматически. Сверяйте их с исходниками перед правкой.</p>
      </div>}
      {mapView !== 'scenarios' && <iframe key={mapView} className="settings-map-frame" title={mapView === 'architecture' ? 'Схема приложения' : 'Граф связей кода'} src={mapView === 'code' ? graphUrl : mapUrl + 'architecture'} sandbox="allow-scripts allow-downloads" loading="lazy" />}
    </section>
  </>
}
