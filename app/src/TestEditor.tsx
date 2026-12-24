import GlassSelect from './GlassSelect'
import BackButton from './BackButton'
import { appConfirm } from './AppDialog'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ClipboardCopy, FileText, GripVertical, HelpCircle, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'

type Option = { id?: string; text: string; correct: boolean; image_asset_id?: string | null }
type Question = { id?: string; kind: 'single' | 'multiple' | 'free_text'; prompt: string; required: boolean; image_asset_id?: string | null; options: Option[] }
type Test = { id: string; title: string; summary: string; time_limit_minutes: number | null; max_attempts: number; min_correct: number; reward_points: number; correction_days: number; shuffle_questions: boolean; shuffle_options: boolean; show_results: boolean; row_version: number; questions: Question[] }
const api = '/education-next/api'

function TestImageInput({ value, onChange, label }: { value?: string | null; onChange: (id: string | null) => void; label: string }) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  async function upload(file?: File) {
    if (!file) return
    setUploading(true); setError('')
    try {
      const body = new FormData()
      body.append('kind', 'image')
      body.append('file', file)
      const response = await fetch(`${api}/admin/media/upload`, { method: 'POST', credentials: 'include', body })
      if (!response.ok) throw new Error(`Не удалось загрузить изображение (${response.status}).`)
      const asset = await response.json() as { id: string }
      onChange(asset.id)
    } catch (cause) { setError((cause as Error).message) } finally { setUploading(false) }
  }
  return <div className="test-image-input">
    {value && <><img src={`${api}/media/${value}`} alt={label} /><button type="button" onClick={() => onChange(null)}>Убрать изображение</button></>}
    <label className="test-image-picker"><span>{label}</span><span className="test-image-picker-button">{uploading ? 'Загружаем…' : value ? 'Заменить файл' : 'Выбрать файл'}</span><input type="file" accept=".png,.jpg,.jpeg,.webp" disabled={uploading} onChange={event => { void upload(event.target.files?.[0]); event.target.value = '' }} /></label>
    {uploading && <span>Загружаем…</span>}{error && <span role="alert">{error}</span>}
  </div>
}

export default function TestEditor({ testId, onBack, backLabel = 'К программе курса' }: { testId: string; onBack: () => void; backLabel?: string }) {
  const [test, setTest] = useState<Test | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(false)
  const editSeq = useRef(0)
  const titleInput = useRef<HTMLInputElement>(null)
  const descriptionInput = useRef<HTMLTextAreaElement>(null)
  const thresholdEdited = useRef(false)
  useEffect(() => {
    const field = descriptionInput.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${Math.min(field.scrollHeight, 240)}px`
  }, [test?.summary, preview])

  useEffect(() => {
    let active = true
    thresholdEdited.current = false
    fetch(`${api}/admin/tests/${testId}`, { credentials: 'include' })
      .then(async response => { if (!response.ok) throw new Error(`Не удалось открыть тест (${response.status}).`); return response.json() as Promise<Test> })
      .then(data => { if (active) setTest(data) }).catch(e => { if (active) setError((e as Error).message) })
    return () => { active = false }
  }, [testId])
  useEffect(() => {
    if (!dirty) return
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [dirty])

  function update(change: Partial<Test>) { if (test) {
    const oldAutomatic = test.questions.filter(question => question.kind !== 'free_text').length
    const nextAutomatic = change.questions?.filter(question => question.kind !== 'free_text').length
    if (nextAutomatic !== undefined && nextAutomatic !== oldAutomatic && !thresholdEdited.current && test.min_correct === oldAutomatic)
      change.min_correct = nextAutomatic
    editSeq.current++; setTest({ ...test, ...change }); setDirty(true); setError('')
  } }
  function updateQuestion(index: number, change: Partial<Question>) {
    if (!test) return
    update({ questions: test.questions.map((row, position) => position === index ? { ...row, ...change } : row) })
  }
  function updateOption(questionIndex: number, optionIndex: number, change: Partial<Option>) {
    if (!test) return
    const question = test.questions[questionIndex]
    updateQuestion(questionIndex, { options: question.options.map((row, position) => position === optionIndex ? { ...row, ...change } : row) })
  }
  function moveQuestion(index: number, direction: -1 | 1) {
    if (!test) return
    const questions = [...test.questions]
    const destination = index + direction
    if (destination < 0 || destination >= questions.length) return
    ;[questions[index], questions[destination]] = [questions[destination], questions[index]]
    update({ questions })
  }
  function copyQuestion(index: number) {
    if (!test) return
    const source = test.questions[index]
    const copy: Question = { ...source, id: undefined,
      options: source.options.map(option => ({ ...option, id: undefined })) }
    const questions = [...test.questions]
    questions.splice(index + 1, 0, copy)
    update({ questions })
  }
  const save = useCallback(async () => {
    if (!test || busy || !dirty) return
    const savingSeq = editSeq.current
    setBusy(true); setError('')
    try {
      const response = await fetch(`${api}/admin/tests/${test.id}`, { method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(test) })
      if (!response.ok) throw new Error(response.status === 409 ? 'Тест изменён в другом окне. Обновите страницу.' : `Не удалось сохранить тест (${response.status}).`)
      const saved = await response.json() as Test
      setTest(current => editSeq.current === savingSeq ? saved : current ? { ...current, row_version: saved.row_version } : saved)
      if (editSeq.current === savingSeq) setDirty(false)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [test, busy, dirty])
  useEffect(() => {
    if (!dirty || busy || error) return
    const timer = setTimeout(() => { void save() }, 1000)
    return () => clearTimeout(timer)
  }, [dirty, busy, error, test, save])
  async function back() {
    if (dirty && !await appConfirm('Есть несохранённые изменения. Вернуться без сохранения?')) return
    onBack()
  }

  return <>
    <BackButton label={backLabel} onClick={() => { void back() }} />
    {error && <div role="alert" className="error">{error}</div>}
    {!test && !error && <p>Загружаем тест…</p>}
    {test && <div className="test-editor">
      <div className="test-editor-head">
        <div className="test-editor-title">
          <input ref={titleInput} aria-label="Название теста" value={test.title} onChange={event => update({ title: event.target.value })} />
          <button type="button" aria-label="Изменить название теста" onClick={() => titleInput.current?.focus()}><Pencil size={18} /></button>
        </div>
        <div className="test-editor-head-actions">
          <button type="button" className="test-preview-button" onClick={() => setPreview(value => !value)}>{preview ? 'Редактировать' : 'Предпросмотр'}</button>
          <button type="button" className="primary" disabled={busy || !dirty} onClick={() => { void save() }}>{busy ? 'Сохраняем…' : 'Сохранить тест'}</button>
        </div>
      </div>
      {(busy || error || dirty) && <p className="test-editor-status" role="status">{busy ? 'Сохраняется…' : error ? 'Ошибка сохранения' : 'Не сохранено'}</p>}
      {preview ? <section className="panel test-editor-panel"><h2><HelpCircle size={20} /> Предпросмотр без попытки</h2>{test.questions.map((question, index) =>
        <div className="test-attempt-question test-preview-question" key={question.id ?? index}><h3><span className="test-attempt-number">{index + 1}</span>{question.prompt || 'Вопрос без текста'}</h3>
          {question.image_asset_id && <img className="test-image test-attempt-question-image" src={api + '/media/' + question.image_asset_id} alt={'Изображение вопроса ' + (index + 1)} />}
          {question.kind === 'free_text' ? <textarea disabled placeholder="Свободный ответ" /> : <div className="test-attempt-options">{question.options.map((option, optionIndex) =>
            <label className="test-attempt-option" key={option.id ?? optionIndex}><input disabled type="checkbox" name={'preview-' + index} /><span className="test-attempt-choice" aria-hidden="true" /><span className="test-attempt-option-content"><span>{option.text || `Вариант ${optionIndex + 1}`}</span>
              {option.image_asset_id && <img className="test-image test-attempt-option-image" src={api + '/media/' + option.image_asset_id} alt={'Изображение варианта ' + (optionIndex + 1)} />}</span></label>)}</div>}
        </div>)}</section> : <>
        <section className="panel test-editor-panel test-description-panel">
          <h2><FileText size={20} /> Описание</h2>
          <textarea ref={descriptionInput} aria-label="Описание теста" placeholder="Введите описание" value={test.summary} onChange={event => update({ summary: event.target.value })} />
        </section>
        <section className="panel test-editor-panel test-settings-panel">
          <h2><Settings2 size={20} /> Настройки теста</h2>
          <div className="test-settings-layout"><div className="test-settings-fields">
            <label>Минут на попытку<input type="number" min="1" max="1440" placeholder="Без ограничения" value={test.time_limit_minutes ?? ''} onChange={event => update({ time_limit_minutes: event.target.value ? Number(event.target.value) : null })} /></label>
            <label>Полных попыток<input type="number" min="1" max="100" value={test.max_attempts} onChange={event => update({ max_attempts: Number(event.target.value) })} /></label>
            <label>Нужно правильных ответов<span className="test-threshold-control"><input type="number" min="0" max={test.questions.filter(question => question.kind !== 'free_text').length} value={test.min_correct} onChange={event => { thresholdEdited.current = true; update({ min_correct: Number(event.target.value) }) }} /><span className="test-threshold-total">из {test.questions.filter(question => question.kind !== 'free_text').length}</span></span><small>Свободные ответы проверяются преподавателем.</small></label>
            <label>Дней на исправление ответа<input type="number" min="1" max="365" value={test.correction_days} onChange={event => update({ correction_days: Number(event.target.value) })} /></label>
            <label>Баллов за сданный тест<input type="number" min="0" max="1000000" value={test.reward_points} onChange={event => update({ reward_points: Number(event.target.value) })} /></label>
          </div><div className="test-settings-switches">
            {([['shuffle_questions', 'Перемешивать вопросы'], ['shuffle_options', 'Перемешивать варианты'], ['show_results', 'Показывать результат']] as const).map(([field, label]) =>
              <label className="test-switch-row" key={field}><input type="checkbox" checked={test[field]} onChange={event => update({ [field]: event.target.checked })} /><span className="test-switch" aria-hidden="true" />{label}</label>)}
          </div></div>
        </section>
        <section className="panel test-editor-panel test-questions-panel">
          <div className="test-panel-head"><h2><HelpCircle size={20} /> Вопросы <span className="test-count">{test.questions.length}</span></h2></div>
          {test.questions.map((question, index) => <section className="test-question-card" key={question.id ?? index}>
            <div className="test-question-head"><h3><GripVertical size={17} /> Вопрос {index + 1}</h3>
              <div className="test-question-actions">
                <button type="button" aria-label={'Поднять вопрос ' + (index + 1)} disabled={index === 0} onClick={() => moveQuestion(index, -1)}><ArrowUp size={17} /></button>
                <button type="button" aria-label={'Опустить вопрос ' + (index + 1)} disabled={index === test.questions.length - 1} onClick={() => moveQuestion(index, 1)}><ArrowDown size={17} /></button>
                <button type="button" aria-label={'Копировать вопрос ' + (index + 1)} onClick={() => copyQuestion(index)}><ClipboardCopy size={17} /></button>
                <button type="button" aria-label={'Удалить вопрос ' + (index + 1)} onClick={() => update({ questions: test.questions.filter((_, position) => position !== index) })}><Trash2 size={17} /></button>
              </div>
            </div>
            <div className="test-question-body">
              <label className="test-question-prompt">Формулировка<textarea aria-label={'Формулировка вопроса ' + (index + 1)} placeholder="Введите текст вопроса" value={question.prompt} onChange={event => updateQuestion(index, { prompt: event.target.value })} /></label>
              <label className="test-question-kind">Тип вопроса<GlassSelect value={question.kind} onChange={event => { const kind = event.target.value as Question['kind']; updateQuestion(index, { kind, options: kind === 'free_text' ? [] : question.options.length ? question.options : [{ text: '', correct: true }, { text: '', correct: false }] }) }}><option value="single">Один правильный ответ</option><option value="multiple">Несколько правильных ответов</option><option value="free_text">Свободный текст</option></GlassSelect></label>
              <TestImageInput value={question.image_asset_id} onChange={id => updateQuestion(index, { image_asset_id: id })} label={'Изображение вопроса ' + (index + 1)} />
            </div>
            {question.kind !== 'free_text' && <div className="test-options"><h4>Варианты ответа</h4>
              {question.options.map((option, optionIndex) => <div className="test-option" key={option.id ?? optionIndex}>
                <input className="test-correct-choice" aria-label={'Правильный ответ ' + (optionIndex + 1)} type={question.kind === 'single' ? 'radio' : 'checkbox'} name={'correct-' + index} checked={option.correct} onChange={event => updateQuestion(index, { options: question.options.map((row, position) => ({ ...row, correct: question.kind === 'single' ? position === optionIndex : position === optionIndex ? event.target.checked : row.correct })) })} />
                <input aria-label={'Вариант ' + (optionIndex + 1)} placeholder="Введите вариант ответа" value={option.text} onChange={event => updateOption(index, optionIndex, { text: event.target.value })} />
                <TestImageInput value={option.image_asset_id} onChange={id => updateOption(index, optionIndex, { image_asset_id: id })} label={'Изображение варианта ' + (optionIndex + 1)} />
                <button type="button" aria-label={'Удалить вариант ' + (optionIndex + 1)} onClick={() => updateQuestion(index, { options: question.options.filter((_, position) => position !== optionIndex) })}><Trash2 size={16} /></button>
              </div>)}
              <button type="button" className="test-add-option" onClick={() => updateQuestion(index, { options: [...question.options, { text: '', correct: false }] })}>Добавить вариант</button>
            </div>}
          </section>)}
          {test.questions.length === 0 && <p className="test-empty">Добавьте первый вопрос.</p>}
          <div className="test-add-question-row"><button type="button" className="primary" onClick={() => update({ questions: [...test.questions, { kind: 'single', prompt: '', required: true, options: [{ text: '', correct: true }, { text: '', correct: false }] }] })}><Plus size={17} /> Добавить вопрос</button></div>
        </section>
      </>}
    </div>}
  </>
}
