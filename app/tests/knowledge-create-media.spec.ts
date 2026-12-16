import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

test('knowledge creation uses a compact dialog above the explorer', async ({ page }) => {
  const folders: { id: string; parent_id: string | null; title: string; description: string }[] = []
  const articles: { id: string; folder_id: string; title: string; summary: string; row_version: number; body: object }[] = []
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: { folders, articles } })
    if (path.endsWith('/admin/knowledge/folders') && route.request().method() === 'POST') {
      const folder = { id: 'folder-created', ...route.request().postDataJSON() }
      folders.push(folder)
      return route.fulfill({ status: 201, json: folder })
    }
    if (path.endsWith('/admin/knowledge/articles') && route.request().method() === 'POST') {
      const article = { id: 'article-created', ...route.request().postDataJSON(), summary: '', row_version: 1,
        body: { type: 'doc', content: [{ type: 'paragraph' }] } }
      articles.push(article)
      return route.fulfill({ status: 201, json: article })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.locator('.knowledge-objects.list')).toHaveCSS('overflow', 'hidden')
  await expect(page.locator('.knowledge-objects.list .knowledge-object-head')).toHaveCSS('border-radius', '0px')
  await page.locator('details.knowledge-create-menu summary').first().click()
  await page.getByRole('button', { name: 'Новая папка' }).click()
  const dialog = page.getByRole('dialog', { name: 'Новая папка' })
  await expect(dialog).toBeVisible()
  const bounds = await dialog.boundingBox()
  expect(bounds && bounds.width <= 540 && bounds.x > 0 && bounds.y > 0).toBeTruthy()
  await dialog.getByRole('textbox', { name: 'Название папки' }).fill('Документы')
  await dialog.getByRole('button', { name: 'Создать' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Документы' })).toBeVisible()
  await page.locator('details.knowledge-create-menu summary').first().click()
  await page.getByRole('button', { name: 'Новая статья' }).click()
  const articleDialog = page.getByRole('dialog', { name: 'Новая статья' })
  await articleDialog.getByRole('textbox', { name: 'Название статьи' }).fill('Памятка')
  await articleDialog.getByRole('button', { name: 'Создать' }).click()
  await expect(articleDialog).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Название статьи' })).toHaveValue('Памятка')
})

test('a new knowledge article inserts and renders a table, image, audio, video and RUTUBE', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=', 'base64')
  const wav = Buffer.alloc(44 + 16000)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16000, 40)
  const article = { id: 'article-new', folder_id: 'folder-1', title: 'Медиа-памятка', summary: '', row_version: 1,
    body: { type: 'doc', content: [{ type: 'paragraph' }] } as object }
  let created = false
  let uploadIndex = 0
  const video = readFileSync(fileURLToPath(new URL('./fixtures/blue.webm', import.meta.url)))
  await page.route('https://rutube.ru/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>RUTUBE</title>' }))
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if ((path.endsWith('/admin/knowledge') || path.endsWith('/knowledge')) && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Документы', description: '' }], articles: created ? [article] : [],
    } })
    if (path.endsWith('/admin/knowledge/articles') && route.request().method() === 'POST') {
      created = true
      return route.fulfill({ status: 201, json: article })
    }
    if (path.endsWith('/admin/knowledge/articles/article-new') && route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON()
      article.body = payload.body; article.row_version += 1
      return route.fulfill({ json: article })
    }
    if (path.endsWith('/admin/media/upload')) {
      uploadIndex += 1
      return route.fulfill({ status: 201, json: { id: `asset-${uploadIndex}` } })
    }
    if (path.endsWith('/admin/media/rutube')) return route.fulfill({ status: 201, json: { id: 'asset-rutube' } })
    if (/\/media\/asset-(1|2|3|rutube)\/info$/.test(path)) {
      const id = path.split('/').at(-2)
      return route.fulfill({ json: { id, title: id, kind: id === 'asset-2' ? 'audio' : 'video',
        source_type: id === 'asset-rutube' ? 'rutube' : 'upload',
        file_url: id === 'asset-rutube' ? null : `/education-next/api/media/${id}`,
        embed_url: id === 'asset-rutube' ? 'https://rutube.ru/play/embed/abc123/' : null } })
    }
    if (path.endsWith('/media/asset-1')) return route.fulfill({ contentType: 'image/png', body: png })
    if (path.endsWith('/media/asset-2')) return route.fulfill({ contentType: 'audio/wav', body: wav })
    if (path.endsWith('/media/asset-3')) return route.fulfill({ contentType: 'video/webm', body: video })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).dblclick()
  await page.locator('details.knowledge-create-menu summary').first().click()
  await page.getByRole('button', { name: 'Новая статья' }).click()
  await page.getByRole('dialog', { name: 'Новая статья' }).getByRole('textbox', { name: 'Название статьи' }).fill('Медиа-памятка')
  await page.getByRole('dialog', { name: 'Новая статья' }).getByRole('button', { name: 'Создать' }).click()
  await expect(page.getByRole('textbox', { name: 'Название статьи' })).toHaveValue('Медиа-памятка')
  await page.getByRole('button', { name: 'Вставка' }).click()
  await expect(page.getByRole('button', { name: 'Таблица' })).toBeEnabled()
  await page.getByRole('button', { name: 'Таблица' }).click()
  await expect(page.locator('.article-editor table')).toBeVisible()
  await page.locator('.article-editor .tiptap > p').last().click()
  const upload = async (name: string, fileName: string, mimeType: string, buffer: Buffer) => {
    await page.locator('.article-editor .tiptap > p').last().click()
    await page.getByRole('button', { name: 'Вставка' }).click()
    await expect(page.getByRole('button', { name })).toBeEnabled()
    await page.getByRole('button', { name: 'Вставка' }).click()
    const accept = name === 'Изображение' ? '.png,.jpg,.jpeg,.webp' : name === 'Загрузить аудио' ? '.mp3,.wav' : '.mp4,.webm,.mov'
    await page.locator(`input[type="file"][accept="${accept}"]`).setInputFiles({ name: fileName, mimeType, buffer })
  }
  await upload('Изображение', 'diagram.png', 'image/png', png)
  await expect(page.locator('.article-editor img[data-type="article-image"]')).toBeVisible()
  await upload('Загрузить аудио', 'tone.wav', 'audio/wav', wav)
  await expect(page.locator('.article-editor audio[controls]')).toBeVisible()
  await upload('Загрузить видео', 'clip.webm', 'video/webm', video)
  await expect(page.locator('.article-editor video[controls]')).toBeVisible()
  await page.locator('.article-editor .tiptap > p').last().click()
  await page.getByRole('button', { name: 'Вставка' }).click()
  await page.getByRole('button', { name: 'Видео RUTUBE' }).click()
  await page.getByRole('textbox', { name: 'Ссылка на видео RUTUBE' }).fill('https://rutube.ru/video/abc123/')
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page.locator('.article-editor iframe[src="https://rutube.ru/play/embed/abc123/"]')).toBeVisible()
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => JSON.stringify(article.body)).toContain('"type":"table"')
  await expect.poll(() => JSON.stringify(article.body)).toContain('"type":"articleImage"')
  await expect.poll(() => (JSON.stringify(article.body).match(/"type":"mediaEmbed"/g) || []).length).toBe(3)
  await page.getByRole('button', { name: 'К обучению' }).click()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).click()
  await page.getByRole('button', { name: 'Статья Медиа-памятка' }).click()
  await expect(page.locator('.article-editor table')).toBeVisible()
  await expect(page.locator('.article-editor img[data-type="article-image"]')).toBeVisible()
  await expect(page.locator('.article-editor audio[controls]')).toBeVisible()
  await expect(page.locator('.article-editor video[controls]')).toBeVisible()
  await expect(page.locator('.article-editor iframe[src="https://rutube.ru/play/embed/abc123/"]')).toBeVisible()
  await expect(page.locator('.article-editor audio')).toHaveJSProperty('readyState', 4)
  await expect(page.locator('.article-editor video')).toHaveJSProperty('readyState', 4)
  await page.locator('.article-editor audio').evaluate(async element => { const audio = element as HTMLAudioElement; audio.muted = true; await audio.play() })
  await page.locator('.article-editor video').evaluate(async element => { const videoElement = element as HTMLVideoElement; videoElement.muted = true; await videoElement.play() })
  await expect.poll(() => page.locator('.article-editor video').evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0)
})

test('editor inserts a Google document from a knowledge article and reader sees it', async ({ page }) => {
  let readerRequests = 0
  const article = { id: 'article-target', folder_id: 'folder-1', title: 'Новая статья', summary: '', row_version: 1,
    body: { type: 'doc', content: [{ type: 'paragraph' }] } as object }
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/google/admin/sources')) return route.fulfill({ json: [{ article_id: 'article-source', article_title: 'Регламент компании', file_id: 'doc12345678', source_kind: 'google_document', source_url: 'https://docs.google.com/document/d/doc12345678/edit' }] })
    if (path.endsWith('/google/admin/documents/doc12345678/verify')) return route.fulfill({ json: { file_id: 'doc12345678', title: 'Регламент' } })
    if (path.endsWith('/google/articles/article-target/documents/doc12345678')) {
      readerRequests += 1
      if (readerRequests === 1) return route.fulfill({ status: 404, json: { detail: 'Source is not saved yet' } })
      return route.fulfill({ json: { title: 'Регламент', revision_id: '1', fetched_at: '2026-12-15T00:00:00Z', blocks: [{ type: 'paragraph', style: 'NORMAL_TEXT', text: 'Содержимое документа' }] } })
    }
    if (path.endsWith('/admin/knowledge/articles/article-target') && route.request().method() === 'PUT') {
      article.body = route.request().postDataJSON().body; article.row_version += 1
      return route.fulfill({ json: article })
    }
    if (path.endsWith('/admin/knowledge') || path.endsWith('/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Документы', description: '' }], articles: [article] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).dblclick()
  await page.getByRole('button', { name: 'Статья Новая статья' }).dblclick()
  await page.getByRole('button', { name: 'Вставка' }).click()
  await page.getByRole('button', { name: 'Google Документ из Базы знаний' }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить Google Документ' })
  await dialog.getByRole('textbox', { name: 'Поиск документа в Базе знаний' }).fill('регламент')
  await dialog.getByRole('option', { name: /Регламент компании/ }).click()
  await dialog.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.locator('.google-embed')).toContainText('Содержимое документа')
  expect(readerRequests).toBeGreaterThanOrEqual(2)
  await page.getByRole('button', { name: 'Вставка' }).click()
  await page.getByRole('button', { name: 'Google Документ по ссылке' }).click()
  await page.getByRole('textbox', { name: 'Ссылка на Google Документ' }).fill('https://docs.google.com/document/d/doc12345678/edit')
  await page.getByRole('dialog', { name: 'Добавить Google Документ' }).getByRole('button', { name: 'Добавить' }).click()
  await expect(page.locator('.google-embed')).toHaveCount(2)
  await expect.poll(() => JSON.stringify(article.body)).toContain('google_document')
  await page.getByRole('button', { name: 'К обучению' }).click()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).click()
  await page.getByRole('button', { name: 'Статья Новая статья' }).click()
  await expect(page.locator('.google-embed')).toHaveCount(2)
  await expect(page.locator('.google-embed').first()).toContainText('Содержимое документа')
})
