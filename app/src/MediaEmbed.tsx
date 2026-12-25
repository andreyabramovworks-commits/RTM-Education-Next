import GlassSelect from './GlassSelect'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { Maximize, Minimize, Pause, Play, RotateCw, Volume2 } from 'lucide-react'
import useVideoOrientation from './useVideoOrientation'

type MediaInfo = { id: string; kind: 'video' | 'audio'; source_type: 'upload' | 'rutube'; title: string; file_url: string | null; embed_url: string | null; thumbnail_url?: string | null; duration_seconds?: number | null }
type WatchStatus = { percent: number; threshold: number; complete: boolean }

function AudioPlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [audioError, setAudioError] = useState(false)
  const format = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
  return <div className="media-audio-player"><audio ref={audio} src={src} preload="metadata" onLoadedMetadata={event => { setDuration(event.currentTarget.duration || 0); setAudioError(false) }} onError={() => setAudioError(true)} onTimeUpdate={event => setTime(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <button type="button" className="media-audio-play" aria-label={playing ? 'Пауза' : 'Воспроизвести'} onClick={() => { if (!audio.current) return; if (playing) audio.current.pause(); else void audio.current.play().catch(() => setAudioError(true)) }}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
    <span className="media-audio-time">{format(time)}</span><input aria-label="Позиция аудио" type="range" min="0" max={duration || 1} step="0.1" value={time} onChange={event => { if (audio.current) audio.current.currentTime = Number(event.target.value) }} style={{ '--media-progress': `${duration ? time / duration * 100 : 0}%` } as CSSProperties} /><span className="media-audio-time">{format(duration)}</span><Volume2 size={17} aria-hidden="true" />{audioError && <span className="media-audio-error" role="alert">Аудио недоступно</span>}</div>
}

export default function MediaBlock({ node, editor, getPos, updateAttributes, deleteNode, assignmentId }: NodeViewProps & { assignmentId?: string }) {
  const assetId = String(node.attrs.assetId || '')
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [error, setError] = useState('')
  const [watchError, setWatchError] = useState('')
  const [retry, setRetry] = useState(0)
  const [replacing, setReplacing] = useState(false)
  const [replacementUrl, setReplacementUrl] = useState<string | null>(null)
  const [watchStatus, setWatchStatus] = useState<WatchStatus | null>(null)
  const replacementInput = useRef<HTMLInputElement>(null)
  const videoFrame = useRef<HTMLDivElement>(null)
  const [rotated, setRotated] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [portrait, setPortrait] = useVideoOrientation(info?.thumbnail_url)
  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false) }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKeyDown) }
  }, [expanded])
  useEffect(() => {
    let enteredNative = false
    const changed = () => {
      if (document.fullscreenElement === videoFrame.current) enteredNative = true
      else if (enteredNative) { enteredNative = false; setExpanded(false); setRotated(false) }
    }
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])
  const lastWatchSent = useRef(0)
  const watchQueue = useRef(Promise.resolve())
  const [, refreshPosition] = useState(0)
  useEffect(() => {
    const changed = () => refreshPosition(value => value + 1)
    editor.on('transaction', changed)
    return () => { editor.off('transaction', changed) }
  }, [editor])
  const position = getPos()
  const index = typeof position === 'number' ? editor.state.doc.resolve(position).index(0) : -1
  const canMoveUp = index > 0
  const canMoveDown = index >= 0 && index < editor.state.doc.childCount - 1
  const playlistName = String(node.attrs.playlistName || '')
  const playlistKey = playlistName.trim()
  const playlistPositions: number[] = []
  if (playlistKey) editor.state.doc.descendants((item, pos) => {
    if (item.type.name === 'mediaEmbed' && String(item.attrs.playlistName || '').trim() === playlistKey) playlistPositions.push(pos)
  })
  const playlistIndex = playlistPositions.indexOf(typeof position === 'number' ? position : -1)

  function nextInPlaylist() {
    const next = playlistPositions[playlistIndex + 1]
    if (next === undefined) return
    const element = editor.view.nodeDOM(next)
    if (element instanceof HTMLElement) element.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  async function fullscreenVideo(forceRotate = false) {
    const frame = videoFrame.current
    if (!frame) return
    if (expanded) {
      if (document.fullscreenElement === frame) await document.exitFullscreen().catch(() => {})
      setExpanded(false)
      setRotated(false)
    } else {
      setRotated(forceRotate || (window.innerWidth <= 760 && window.innerHeight > window.innerWidth && !portrait))
      setExpanded(true)
      try { await frame.requestFullscreen?.() } catch { /* Keep the app-sized fallback in Bitrix WebView. */ }
    }
  }
  function rotateVideo() {
    if (expanded) setRotated(value => !value)
    else void fullscreenVideo(true)
  }

  function move(direction: -1 | 1) {
    const pos = getPos()
    if (typeof pos !== 'number') return
    editor.commands.command(({ tr, state }) => {
      const current = state.doc.nodeAt(pos)
      const currentIndex = state.doc.resolve(pos).index(0)
      if (!current || (direction < 0 && currentIndex === 0) ||
        (direction > 0 && currentIndex >= state.doc.childCount - 1)) return false
      const neighbor = state.doc.child(currentIndex + direction)
      tr.delete(pos, pos + current.nodeSize)
      tr.insert(direction < 0 ? pos - neighbor.nodeSize : pos + neighbor.nodeSize, current)
      return true
    })
    editor.commands.focus()
  }

  async function replaceFile(file: File | undefined) {
    if (!file || !info || info.source_type !== 'upload') return
    setReplacing(true); setError('')
    try {
      const body = new FormData()
      body.append('kind', info.kind)
      body.append('file', file)
      const response = await fetch('/education-next/api/admin/media/upload', {
        method: 'POST', credentials: 'include', body,
      })
      if (!response.ok) throw new Error('Не удалось загрузить новый файл. Проверьте формат и размер.')
      const asset = await response.json() as { id: string }
      updateAttributes({ assetId: asset.id })
    } catch (cause) { setError((cause as Error).message) }
    finally { setReplacing(false) }
  }

  async function replaceRutube(url: string) {
    if (!url) return
    setReplacing(true); setError('')
    try {
      const response = await fetch('/education-next/api/admin/media/rutube', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, title: info?.title || 'Видео RUTUBE' }),
      })
      if (!response.ok) throw new Error('Не удалось заменить видео. Проверьте ссылку RUTUBE.')
      const asset = await response.json() as { id: string }
      updateAttributes({ assetId: asset.id })
      setReplacementUrl(null)
    } catch (cause) { setError((cause as Error).message) }
    finally { setReplacing(false) }
  }
  useEffect(() => {
    let active = true
    fetch(`/education-next/api/media/${assetId}/info`, { credentials: 'include' })
      .then(async response => { if (!response.ok) throw new Error('Материал сейчас недоступен.'); return response.json() as Promise<MediaInfo> })
      .then(value => { if (active) { setInfo(value); setError('') } })
      .catch(e => { if (active) setError((e as Error).message) })
    return () => { active = false }
  }, [assetId, retry])
  const watchEnabled = !editor.isEditable && Boolean(assignmentId) &&
    info?.source_type === 'upload' && info.kind === 'video' && node.attrs.completionMode === 'watch'
  const caption = String(node.attrs.caption || '').trim()
  const mediaTitle = info?.kind === 'audio' && !editor.isEditable && caption ? caption : info?.title || 'Медиа'
  useEffect(() => {
    if (!watchEnabled || !assignmentId) return
    let active = true
    fetch(`/education-next/api/my/assignments/${assignmentId}/media/${assetId}/watch`, { credentials: 'include' })
      .then(async response => { if (!response.ok) throw new Error('Не удалось получить прогресс видео.'); return response.json() as Promise<WatchStatus> })
      .then(status => { if (active) { setWatchStatus(status); setWatchError('') } })
      .catch(cause => { if (active) setWatchError((cause as Error).message) })
    return () => { active = false }
  }, [watchEnabled, assignmentId, assetId])

  function watchTick(video: HTMLVideoElement, playing: boolean, force = false) {
    if (!watchEnabled || !assignmentId || !Number.isFinite(video.currentTime)) return
    const now = Date.now()
    if (!force && now - lastWatchSent.current < 2000) return
    lastWatchSent.current = now
    const position_seconds = video.currentTime
    watchQueue.current = watchQueue.current.then(async () => {
      const response = await fetch(`/education-next/api/my/assignments/${assignmentId}/media/${assetId}/watch`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position_seconds, playing }),
      })
      if (!response.ok) throw new Error('Не удалось сохранить просмотр видео.')
      setWatchStatus(await response.json() as WatchStatus)
      setWatchError('')
    }).catch(cause => setWatchError((cause as Error).message))
  }
  const videoControls = <div className="media-video-controls"><button type="button" aria-label={rotated ? 'Вернуть положение видео' : 'Повернуть видео'} title={rotated ? 'Вернуть положение' : 'Повернуть видео'} aria-pressed={rotated} onClick={rotateVideo}><RotateCw size={18} /></button><button type="button" aria-label={expanded ? 'Свернуть видео' : 'На весь экран'} title={expanded ? 'Свернуть' : 'На весь экран'} aria-pressed={expanded} onClick={() => void fullscreenVideo()}>{expanded ? <Minimize size={18} /> : <Maximize size={18} />}</button></div>
  return <NodeViewWrapper className="media-embed" contentEditable={false}>
    <div className="media-embed-head"><strong>{mediaTitle}</strong>{editor.isEditable && <div className="media-embed-actions">
      <button type="button" disabled={!canMoveUp || replacing} onClick={() => move(-1)}>Выше</button>
      <button type="button" disabled={!canMoveDown || replacing} onClick={() => move(1)}>Ниже</button>
      {info?.source_type === 'rutube' ? <button type="button" disabled={replacing} onClick={() => setReplacementUrl('')}>Заменить</button>
        : info?.source_type === 'upload' ? <><button type="button" disabled={replacing} onClick={() => replacementInput.current?.click()}>Заменить</button>
          <input ref={replacementInput} type="file" hidden accept={info.kind === 'video' ? '.mp4,.webm,.mov' : '.mp3,.wav'}
            onChange={event => { void replaceFile(event.target.files?.[0]); event.target.value = '' }} /></> : null}
      <button type="button" disabled={replacing} onClick={deleteNode}>Удалить</button>
    </div>}</div>
    {error ? <p role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Повторить</button></p>
      : !info ? <p>Загружаем материал…</p>
      : info.source_type === 'rutube' && info.embed_url ? <div ref={videoFrame} className={`media-video ${portrait ? 'media-video-portrait' : 'media-video-landscape'} ${rotated ? 'media-video-rotated' : ''} ${expanded ? 'media-video-expanded' : ''}`}><iframe title={info.title} src={info.embed_url} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />{videoControls}</div>
      : info.kind === 'video' && info.file_url ? <div ref={videoFrame} className={`media-video ${portrait ? 'media-video-portrait' : 'media-video-landscape'} ${rotated ? 'media-video-rotated' : ''} ${expanded ? 'media-video-expanded' : ''}`}><video controls preload="metadata" src={info.file_url}
          onLoadedMetadata={event => setPortrait(event.currentTarget.videoHeight > event.currentTarget.videoWidth * 1.15)}
          onPlay={event => watchTick(event.currentTarget, true, true)}
          onTimeUpdate={event => { if (!event.currentTarget.paused && !event.currentTarget.seeking) watchTick(event.currentTarget, true) }}
          onPause={event => watchTick(event.currentTarget, false, true)}
          onSeeking={event => watchTick(event.currentTarget, false, true)}
          onSeeked={event => { if (!event.currentTarget.paused) watchTick(event.currentTarget, true, true) }}
          onEnded={event => watchTick(event.currentTarget, false, true)} />{videoControls}</div>
      : info.file_url ? <AudioPlayer src={info.file_url} /> : <p>Материал недоступен.</p>}
    {editor.isEditable ? <label>Описание<input value={String(node.attrs.caption || '')} onChange={event => updateAttributes({ caption: event.target.value })} /></label>
      : caption && caption !== mediaTitle && <p>{caption}</p>}
    {editor.isEditable && replacementUrl !== null && <form className="media-replace-form" onSubmit={event => { event.preventDefault(); if (replacementUrl.trim()) void replaceRutube(replacementUrl.trim()) }}><label>Новая ссылка RUTUBE<input autoFocus type="url" value={replacementUrl} onChange={event => setReplacementUrl(event.target.value)} /></label><button type="submit" disabled={replacing || !replacementUrl.trim()}>Сохранить</button><button type="button" onClick={() => setReplacementUrl(null)}>Отмена</button></form>}
    {editor.isEditable && info?.kind === 'video' && <div className="media-watch-settings"><label>Подтверждение просмотра<GlassSelect value={String(node.attrs.completionMode || 'button')} onChange={event => updateAttributes({ completionMode: event.target.value })}><option value="button">Кнопкой после ознакомления</option>{info.source_type === 'upload' && info.duration_seconds && <option value="watch">По просмотренным участкам</option>}</GlassSelect></label>{node.attrs.completionMode === 'watch' && info.source_type === 'upload' && <label>Порог просмотра, %<input type="number" min="50" max="100" value={Number(node.attrs.watchThresholdPercent || 90)} onChange={event => updateAttributes({ watchThresholdPercent: Number(event.target.value) })} /></label>}</div>}
    {editor.isEditable && info?.kind === 'video' && <label className="media-playlist-field">Плейлист <input placeholder="Название плейлиста, если видео связано с другими" value={playlistName} onChange={event => updateAttributes({ playlistName: event.target.value })} /></label>}
    {editor.isEditable && info?.source_type === 'rutube' && <p>Просмотр RUTUBE подтверждается кнопкой ознакомления или тестом статьи. Автоматический зачёт просмотра пока недоступен.</p>}
    {!editor.isEditable && info?.kind === 'video' && playlistKey && <div className="media-playlist-navigation"><span>Плейлист «{playlistKey}» · {playlistIndex + 1} из {playlistPositions.length}</span>{playlistIndex >= 0 && playlistIndex < playlistPositions.length - 1 && <button type="button" onClick={nextInPlaylist}>Следующее видео ↓</button>}</div>}
    {watchEnabled && <p className="media-watch-status" role="status">{watchError || (watchStatus ? `${watchStatus.complete ? 'Просмотр подтверждён' : 'Просмотрено'}: ${watchStatus.percent}% · нужно ${watchStatus.threshold}%` : 'Проверяем просмотр…')}</p>}
  </NodeViewWrapper>
}
