import { createElement, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { ListTree, Maximize2, Minus, Plus, X } from 'lucide-react'
import { createPortal } from 'react-dom'

type TextRun = { text: string; bold: boolean; italic: boolean; underline: boolean; link: string;
  font_family?: string; font_size_pt?: number | null; color?: string; highlight?: string;
  image_object_id?: string; width_pt?: number | null; height_pt?: number | null; alt?: string }
type Paragraph = { type: 'paragraph'; style: string; text: string; runs?: TextRun[]; alignment?: string;
  line_spacing?: number; space_above_pt?: number | null; space_below_pt?: number | null;
  indent_start_pt?: number | null; indent_first_line_pt?: number | null;
  list_marker?: string; list_level?: number }
type TableCell = { blocks: Block[]; row_span?: number; column_span?: number; background?: string }
type Block = Paragraph | { type: 'table'; rows: string[][]; cells?: TableCell[][] } | { type: 'sheet'; title: string; rows: string[][] }
type LiveDocument = { title: string; revision_id: string; blocks: Block[]; fetched_at: string }
type Snapshot = { text: string; fetched_at: string; revision_id: string; title?: string; blocks?: Block[] }

function DocumentOutline({ headings, fileId }: { headings: { index: number; level: number; title: string }[]; fileId: string }) {
  const [open, setOpen] = useState(false)
  const jump = (index: number) => {
    setOpen(false)
    window.setTimeout(() => window.document.getElementById(`google-heading-${fileId}-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }
  const entries = headings.map(heading => <button key={heading.index} type="button" style={{ paddingLeft: `${14 + (heading.level - 1) * 13}px` }} onClick={() => jump(heading.index)}>{heading.title}</button>)
  return <>
    <nav className="google-document-outline" aria-label="Заголовки документа"><strong>В документе</strong>{entries}</nav>
    <button type="button" className="google-outline-trigger" aria-expanded={open} onClick={() => setOpen(value => !value)}><ListTree size={17} aria-hidden="true" />{open ? 'Скрыть оглавление' : 'Открыть оглавление'}</button>
    {open && createPortal(<div className="google-outline-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}><section className="google-outline-sheet" role="dialog" aria-modal="true" aria-label="Оглавление документа"><header><h2>Оглавление</h2><button type="button" aria-label="Скрыть оглавление" onClick={() => setOpen(false)}><X size={19} /></button></header><nav aria-label="Заголовки документа">{entries}</nav></section></div>, window.document.body)}
  </>
}

function GoogleDocumentImage({ articleId, fileId, run }: { articleId: string; fileId: string; run: TextRun }) {
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setAttempt(0)
    setFailed(false)
  }, [articleId, fileId, run.image_object_id])
  const source = `/education-next/api/google/articles/${encodeURIComponent(articleId)}/documents/${encodeURIComponent(fileId)}/images/${encodeURIComponent(run.image_object_id || '')}`
  if (failed) return <button type="button" className="google-image-retry" onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>
    <RefreshCw size={16} aria-hidden="true" /> Загрузить изображение повторно
  </button>
  return <img alt={run.alt || 'Изображение документа'} role="button" tabIndex={0} loading="lazy" decoding="async"
    aria-label="Открыть изображение во весь экран" src={`${source}?attempt=${attempt}`}
    onError={() => {
      if (attempt >= 3) { setFailed(true); return }
      window.setTimeout(() => setAttempt(value => value + 1), 600 * (attempt + 1))
    }}
    style={{ maxWidth: '100%', width: run.width_pt ? `${run.width_pt}pt` : undefined,
      height: run.height_pt ? `${run.height_pt}pt` : undefined, objectFit: 'contain' }} />
}

function paragraphContent(block: Paragraph, articleId: string, fileId: string) {
  if (!block.runs) return block.text
  return block.runs.map((run, index) => {
    if (run.image_object_id) return <GoogleDocumentImage key={run.image_object_id || index} articleId={articleId} fileId={fileId} run={run} />
    let content: ReactNode = run.text
    if (run.bold) content = <strong>{content}</strong>
    if (run.italic) content = <em>{content}</em>
    if (run.underline) content = <u>{content}</u>
    if (/^https:\/\//.test(run.link)) content = <a href={run.link} target="_blank" rel="noopener noreferrer">{content}</a>
    const style: CSSProperties = {
      fontFamily: run.font_family || undefined,
      fontSize: run.font_size_pt ? `${run.font_size_pt}pt` : undefined,
      color: /^#[0-9a-f]{6}$/i.test(run.color || '') ? run.color : undefined,
      backgroundColor: /^#[0-9a-f]{6}$/i.test(run.highlight || '') ? run.highlight : undefined,
    }
    return <span key={index} style={style}>{content}</span>
  })
}

function paragraphStyle(block: Paragraph): CSSProperties {
  const align = { CENTER: 'center', END: 'right', JUSTIFIED: 'justify', START: 'left' } as const
  const spacing = Number(block.line_spacing)
  const largestRunSize = Math.max(0, ...(block.runs || []).map(run => run.font_size_pt || 0))
  return {
    textAlign: align[block.alignment as keyof typeof align] || 'left',
    fontSize: largestRunSize ? `${largestRunSize}pt` : undefined,
    lineHeight: spacing >= 50 && spacing <= 300 ? spacing / 100 : undefined,
    marginTop: block.space_above_pt != null ? `${block.space_above_pt}pt` : undefined,
    marginBottom: block.space_below_pt != null ? `${block.space_below_pt}pt` : undefined,
    marginLeft: block.indent_start_pt != null ? `${block.indent_start_pt}pt` : undefined,
    textIndent: block.indent_first_line_pt != null && block.indent_start_pt != null
      ? `${block.indent_first_line_pt - block.indent_start_pt}pt` : undefined,
  }
}

function DocumentTable({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  return <div className="google-table-block">
    <div className="google-table-inline">{children}</div>
    <button type="button" className="google-table-open" onClick={() => { setZoom(1); setOpen(true) }}><Maximize2 size={16} /> Читать таблицу</button>
    {open && createPortal(<div className="google-table-overlay" role="presentation"><section className="google-table-sheet" role="dialog" aria-modal="true" aria-label="Просмотр таблицы">
      <header><strong>Таблица документа</strong><button type="button" aria-label="Закрыть таблицу" onClick={() => setOpen(false)}><X size={20} /></button></header>
      <div className="google-table-viewport"><div className="google-table-zoom" style={{ zoom }}>{children}</div></div>
      <footer><span>Двигайте таблицу внутри окна</span><div><button type="button" aria-label="Уменьшить" disabled={zoom <= .7} onClick={() => setZoom(value => Math.max(.7, +(value - .15).toFixed(2)))}><Minus size={17} /></button><span>{Math.round(zoom * 100)}%</span><button type="button" aria-label="Увеличить" disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, +(value + .15).toFixed(2)))}><Plus size={17} /></button></div></footer>
    </section></div>, window.document.body)}
  </div>
}

function renderDocumentBlock(block: Block, index: number, articleId: string, fileId: string): ReactNode {
  if (block.type === 'sheet') return <div key={index}><h3>{block.title}</h3><DocumentTable><table><tbody>{block.rows.map((row, rowIndex) =>
    <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></DocumentTable></div>
  if (block.type === 'table') return <DocumentTable key={index}><table><tbody>{block.rows.map((row, rowIndex) =>
    <tr key={rowIndex}>{row.map((cell, cellIndex) => {
      const structured = block.cells?.[rowIndex]?.[cellIndex]
      return <td key={cellIndex} rowSpan={structured?.row_span || 1} colSpan={structured?.column_span || 1}
        style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(structured?.background || '') ? structured?.background : undefined }}>
        {structured ? structured.blocks.map((nested, nestedIndex) => renderDocumentBlock(nested, nestedIndex, articleId, fileId)) : cell}
      </td>
    })}</tr>)}</tbody></table></DocumentTable>
  const imageRuns = (block.runs || []).filter(run => run.image_object_id)
  if (imageRuns.length > 1 && (block.runs || []).every(run => run.image_object_id || !run.text.trim()))
    return <div key={index} className="google-image-row" style={paragraphStyle(block)}>{imageRuns.map((run, imageIndex) =>
      <GoogleDocumentImage key={run.image_object_id || imageIndex} articleId={articleId} fileId={fileId} run={run} />)}</div>
  if (block.list_marker !== undefined) return <p key={index} className="google-list-item"
    style={{ ...paragraphStyle(block), marginLeft: block.indent_start_pt != null
      ? `${block.indent_start_pt}pt` : `${Math.min(8, block.list_level || 0) * 20}px`, textIndent: undefined }}>
    <span className="google-list-marker" aria-hidden="true">{block.list_marker}</span>
    <span>{paragraphContent(block, articleId, fileId)}</span></p>
  if (/^HEADING_[1-6]$/.test(block.style)) {
    const level = Number(block.style.slice(-1))
    return createElement(`h${level}`, { key: index, id: `google-heading-${fileId}-${index}`, style: paragraphStyle(block) }, paragraphContent(block, articleId, fileId))
  }
  if (block.style === 'TITLE' || block.style === 'SUBTITLE') return <p key={index}
    className={block.style === 'TITLE' ? 'google-document-title' : 'google-document-subtitle'}
    style={paragraphStyle(block)}>{paragraphContent(block, articleId, fileId)}</p>
  return <p key={index} style={paragraphStyle(block)}>{paragraphContent(block, articleId, fileId)}</p>
}

export default function GoogleBlock({ node, editor, deleteNode, articleId }: NodeViewProps & { articleId: string }) {
  const fileId = String(node.attrs.fileId || '')
  const kind = node.type.name
  const snapshot = node.attrs.snapshot as Snapshot | null
  const [document, setDocument] = useState<LiveDocument | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [loading, setLoading] = useState(!snapshot?.blocks)
  useEffect(() => {
    if (snapshot?.blocks) return
    let active = true
    setLoading(true)
    setError('')
    const resource = kind === 'google_spreadsheet' ? 'spreadsheets' : 'documents'
    fetch(`/education-next/api/google/articles/${articleId}/${resource}/${encodeURIComponent(fileId)}`, { credentials: 'include' })
      .then(async response => {
        // A newly inserted embed can be rendered before article autosave has
        // persisted its source ID. The reader endpoint correctly returns 404
        // during that short interval; retry only in the editor.
        if (response.status === 404 && editor.isEditable && retry < 3) {
          await new Promise(resolve => setTimeout(resolve, 1200))
          if (active) setRetry(value => value + 1)
          return null
        }
        if (!response.ok) throw new Error('Не удалось получить актуальное содержимое из Google. Попробуйте позже.')
        return response.json() as Promise<LiveDocument>
      })
      .then(value => { if (active && value) { setDocument(value); setError(''); setLoading(false) } })
      .catch(cause => { if (active) { setError((cause as Error).message); setLoading(false) } })
    return () => { active = false }
  }, [articleId, fileId, kind, retry, snapshot, editor.isEditable])

  const sourceUrl = String(node.attrs.sourceUrl || '')
  const safeSource = /^https:\/\/docs\.google\.com\/(?:document|spreadsheets)\/d\/[A-Za-z0-9_-]+\/edit$/.test(sourceUrl)
  const blocks = snapshot?.blocks || document?.blocks
  const headings = kind === 'google_document' ? (blocks || []).flatMap((block, index) => block.type === 'paragraph' && /^HEADING_[1-6]$/.test(block.style) && block.text.trim()
    ? [{ index, level: Number(block.style.slice(-1)), title: block.text.trim() }] : []) : []
  return <NodeViewWrapper className="google-embed" contentEditable={false}>
    <div className="media-embed-head"><strong>{snapshot?.title || document?.title || (kind === 'google_spreadsheet' ? 'Google Таблица' : 'Google Документ')}</strong><div className="course-actions">{editor.isEditable && safeSource && <a href={sourceUrl} target="_blank" rel="noopener noreferrer">Редактировать в Google</a>}{editor.isEditable && <button type="button" onClick={deleteNode}>Удалить</button>}</div></div>
    {snapshot?.blocks ? <div className={`google-document-layout ${headings.length ? 'has-outline' : ''}`}>
      {headings.length > 0 && <DocumentOutline headings={headings} fileId={fileId} />}
      <div className="google-document-text">{snapshot.blocks.map((block, index) => renderDocumentBlock(block, index, articleId, fileId))}</div></div>
      : error ? <div className="google-document-error" role="alert"><AlertCircle size={20} aria-hidden="true" /><div><strong>Документ пока не загрузился</strong><p>{error}</p><button type="button" className="google-document-retry" onClick={() => setRetry(value => value + 1)}><RefreshCw size={15} aria-hidden="true" /> Загрузить снова</button></div></div>
      : loading || !document ? <p role="status">Загружаем актуальный документ…</p>
      : <div className={`google-document-layout ${headings.length ? 'has-outline' : ''}`}>
        {headings.length > 0 && <DocumentOutline headings={headings} fileId={fileId} />}
        <div className="google-document-text"><p className="google-document-updated">Получено из Google: {new Date(document.fetched_at).toLocaleString('ru-RU')}</p>{document.blocks.map((block, index) => renderDocumentBlock(block, index, articleId, fileId))}</div></div>}
  </NodeViewWrapper>
}
