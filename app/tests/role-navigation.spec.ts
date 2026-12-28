import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const people = [
  { id: 'dev', bitrix_id: 36, name: 'Андрей Абрамов', local_role: 'employee', effective_role: 'developer', active: true },
  { id: 'student', bitrix_id: 73, name: 'Ученик', local_role: 'employee', effective_role: 'employee', active: true },
]

test('developer starts in learner view and can open role management', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const result = path.endsWith('/auth/me') ? { id: 'dev', name: 'Андрей Абрамов', role: 'developer' }
      : path.endsWith('/admin/employees') ? people : []
    if (path.endsWith('/admin/settings/status')) return route.fulfill({ json: {
      bitrix: { client_id_configured: true, installed: true, client_secret_configured: false, notification_scope_verified: false },
      google: { credentials_present: false, server_access_verified: false }, delivery: { pending: 2, retry: 0, failed: 0, uncertain: 0 },
    } })
    await route.fulfill({ json: result })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Обучение' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Админка' })).toBeVisible()
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Сотрудники' }).click()
  await expect(page.getByText('Разработчик · защищено')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Роль: Ученик' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Настройки' }).click()
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible()
  await expect(page.getByText('Ключ приложения на сервере: не задан')).toBeVisible()
  await page.getByRole('button', { name: 'К обучению' }).click()
  await expect(page.getByRole('heading', { name: 'Обучение' })).toBeVisible()
})

test('administrator switches between project maps in settings', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'dev', name: 'Андрей Абрамов', role: 'developer' } })
    if (path.endsWith('/admin/settings/status')) return route.fulfill({ json: {
      bitrix: { client_id_configured: true, installed: true, client_secret_configured: true, notification_scope_verified: true },
      google: { credentials_present: true, server_access_verified: true },
      delivery: { pending: 0, retry: 0, failed: 0, uncertain: 0 },
    } })
    if (path.endsWith('/project-map/architecture')) return route.fulfill({ contentType: 'text/html', body: readFileSync(new URL('../../backend/app/static/project-map.html', import.meta.url), 'utf8') })
    if (path.includes('/project-map/')) return route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>Map</title>' })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Настройки' }).click()
  await expect(page.getByRole('heading', { name: 'Карта приложения' })).toBeVisible()
  await expect(page.getByTitle('Схема приложения')).toHaveAttribute('src', '/education-next/api/admin/settings/project-map/architecture')
  await page.getByRole('button', { name: 'Связи кода' }).click()
  await expect(page.getByTitle('Граф связей кода')).toHaveAttribute('src', '/education-next/api/admin/settings/project-map/code')
  await expect(page.getByRole('link', { name: 'Открыть отдельно' })).toHaveAttribute('href', '/education-next/api/admin/settings/project-map/code')
  await page.getByLabel('Область кода').selectOption({ label: 'Видео и обложки' })
  await expect(page.getByTitle('Граф связей кода')).toHaveAttribute('src', /focus=backend%2Fapp%2Fmedia.py/)
  await page.getByRole('button', { name: 'Схема', exact: true }).click()
  await page.getByTitle('Схема приложения').evaluate(frame => frame.scrollIntoView({ block: 'start', behavior: 'instant' }))
  const diagram = page.frameLocator('iframe[title="Схема приложения"]')
  await diagram.locator('svg [data-node-id="content"]').first().click()
  await expect(diagram.getByRole('dialog')).toHaveAccessibleName('Контент и медиа')
  await diagram.getByRole('button', { name: 'Открыть схему модуля' }).click()
  const module = diagram.getByRole('region', { name: 'Контент и медиа' })
  await expect(module.locator('svg path[marker-end]')).toHaveCount(5)
  await module.getByRole('button', { name: 'Статья и папка', exact: true }).click()
  await expect(module.getByRole('status')).toContainText('вложенные материалы')
  await module.getByRole('button', { name: 'К общей схеме' }).click()
  await expect(module).toBeHidden()
  await diagram.locator('svg [data-node-id="content"]').first().click()
  await diagram.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(diagram.getByRole('dialog')).toBeHidden()
})

test('ordinary employee has no admin entry', async ({ page }) => {
  await page.route('**/education-next/api/auth/me', route => route.fulfill({ json: { id: 'student', name: 'Ученик', role: 'employee' } }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Обучение' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Админка' })).toHaveCount(0)
})

test('administrator previews catalog import before adding entries', async ({ page }) => {
  let imported = false
  let calls = 0
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'dev', name: 'Андрей Абрамов', role: 'developer' } })
    if (path.endsWith('/admin/knowledge/catalog-import/preview')) return route.fulfill({ json: {
      folders: 2, articles: 3, new_folders: imported ? 0 : 2, new_articles: imported ? 0 : 3,
      external_links: [8], warnings: [{ row: 9, reason: 'Ссылка не является HTTPS URL' }],
    } })
    if (path.endsWith('/admin/knowledge/catalog-import') && route.request().method() === 'POST') {
      calls++
      expect(route.request().postDataJSON()).toEqual({ confirmed: true })
      imported = true
      return route.fulfill({ json: { folders: 2, articles: 3, warnings: [] } })
    }
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: imported ? [{ id: 'folder-1', parent_id: null, title: 'Импортировано', description: '' }] : [],
      articles: imported ? [{ id: 'article-1', folder_id: 'folder-1', title: 'Документ', summary: '',
        body: { type: 'doc', content: [] }, row_version: 1, updated_at: '2026-11-26T12:00:00Z' }] : [],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.locator('.knowledge-more-menu summary').click()
  await page.getByRole('button', { name: 'Импорт из каталога' }).click()
  await expect(page.getByLabel('Предпросмотр импорта')).toContainText('Новых: 2 папок и 3 статей')
  await expect(page.getByLabel('Предпросмотр импорта')).toContainText('Строка 9')
  expect(calls).toBe(0)
  await page.getByRole('button', { name: 'Добавить новые записи' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('button', { name: 'Папка Импортировано', exact: true })).toBeVisible()
  expect(calls).toBe(1)
})

test('editor copies an article from another course after preview', async ({ page }) => {
  const target = { id: 'target-course', title: 'Новый курс', description: '', mode: 'free', status: 'draft', row_version: 4,
    updated_at: '2026-11-25T12:00:00Z', sections: [{ id: 'target-section', title: 'Раздел', position: 0, items: [] }] }
  const source = { id: 'source-course', title: 'Исходный курс', description: '', mode: 'active', status: 'active', row_version: 2,
    updated_at: '2026-11-25T12:00:00Z', sections: [{ id: 'source-section', title: 'Введение', position: 0,
      items: [{ id: 'source-item', kind: 'article', article_id: 'source-article', test_id: null, title: 'Правила', position: 0, required: true }] }] }
  let copiedItemId = ''
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [target, source] })
    if (path.endsWith('/admin/courses/target-course')) return route.fulfill({ json: target })
    if (path.endsWith('/admin/courses/source-course')) return route.fulfill({ json: source })
    if (path.endsWith('/admin/courses/source-course/articles/source-article')) return route.fulfill({ json: {
      id: 'source-article', title: 'Правила', summary: 'Описание правил', body: { type: 'doc', content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Текст исходной статьи' }] }] },
    } })
    if (path.endsWith('/admin/courses/target-course/sections/target-section/copy-item')) {
      copiedItemId = route.request().postDataJSON().source_item_id
      return route.fulfill({ status: 201, json: { id: 'new-item', article_id: 'new-article', row_version: 5 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Новый курс/ }).click()
  await page.locator('.course-section .course-menu summary').click()
  await page.getByRole('button', { name: 'Копировать из другого курса' }).click()
  const dialog = page.getByRole('dialog', { name: 'Копировать из другого курса' })
  await dialog.getByRole('button', { name: 'Исходный курс' }).click()
  await dialog.getByRole('button', { name: /Правила/ }).click()
  await expect(dialog.getByText('Текст исходной статьи')).toBeVisible()
  await dialog.getByRole('button', { name: 'Создать копию' }).click()
  await expect(dialog).toHaveCount(0)
  expect(copiedItemId).toBe('source-item')
})

test('editor previews sequential course without creating learner records', async ({ page }) => {
  const course = { id: 'course-preview', title: 'Вводный курс', description: '', mode: 'sequential',
    status: 'draft', row_version: 2, updated_at: '2026-11-25T12:00:00Z', sections: [
      { id: 'section-1', title: 'Введение', position: 0, items: [
        { id: 'item-article', kind: 'article', article_id: 'article-1', test_id: null, title: 'Правила', position: 0, required: true },
        { id: 'item-test', kind: 'test', article_id: null, test_id: 'test-1', title: 'Проверка', position: 1, required: true },
      ] },
    ] }
  const mutations: string[] = []
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (route.request().method() !== 'GET') mutations.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/my/assignments') || path.endsWith('/admin/campaigns')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-preview')) return route.fulfill({ json: course })
    if (path.endsWith('/admin/courses/course-preview/articles/article-1')) return route.fulfill({ json: {
      id: 'article-1', title: 'Правила', summary: '', row_version: 1,
      body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Изучите правила.' }] }] },
    } })
    if (path.endsWith('/admin/tests/test-1')) return route.fulfill({ json: {
      id: 'test-1', title: 'Проверка', summary: '', time_limit_minutes: 15, max_attempts: 2, min_correct: 1,
      questions: [{ id: 'question-1', kind: 'single', prompt: 'Что сделать сначала?', options: [
        { id: 'option-1', text: 'Прочитать правила' }, { id: 'option-2', text: 'Пропустить' },
      ] }],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Вводный курс/ }).click()
  await page.locator('.course-actions .course-menu summary').click()
  await page.getByRole('button', { name: 'Предпросмотр курса' }).click()
  const testButton = page.getByRole('button', { name: /Тест Проверка/ })
  await expect(testButton).toBeDisabled()
  await page.getByRole('button', { name: /Правила/ }).click()
  await expect(page.getByText('Изучите правила.')).toBeVisible()
  await page.getByRole('button', { name: 'Смоделировать завершение' }).click()
  await expect(testButton).toBeEnabled()
  await testButton.click()
  await expect(page.getByText('Что сделать сначала?')).toBeVisible()
  await page.getByRole('button', { name: 'Смоделировать завершение' }).click()
  expect(mutations).toEqual([])
})

test('editor previews questions before copying a test from another course', async ({ page }) => {
  const target = { id: 'target-course', title: 'Новый курс', description: '', mode: 'free', status: 'draft', row_version: 4,
    updated_at: '2026-11-25T12:00:00Z', sections: [{ id: 'target-section', title: 'Раздел', position: 0, items: [] }] }
  const source = { id: 'source-course', title: 'Исходный курс', description: '', mode: 'active', status: 'active', row_version: 2,
    updated_at: '2026-11-25T12:00:00Z', sections: [{ id: 'source-section', title: 'Введение', position: 0,
      items: [{ id: 'source-test-item', kind: 'test', article_id: null, test_id: 'source-test', title: 'Проверка знаний', position: 0, required: true }] }] }
  let copiedItemId = ''
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [target, source] })
    if (path.endsWith('/admin/courses/target-course')) return route.fulfill({ json: target })
    if (path.endsWith('/admin/courses/source-course')) return route.fulfill({ json: source })
    if (path.endsWith('/admin/tests/source-test')) return route.fulfill({ json: {
      id: 'source-test', title: 'Проверка знаний', summary: 'После вводного раздела',
      questions: [{ kind: 'single', prompt: 'Как действовать при ошибке?' },
        { kind: 'free_text', prompt: 'Опишите порядок проверки.' }],
    } })
    if (path.endsWith('/admin/courses/target-course/sections/target-section/copy-item')) {
      copiedItemId = route.request().postDataJSON().source_item_id
      return route.fulfill({ status: 201, json: { id: 'new-item', test_id: 'new-test', row_version: 5 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Новый курс/ }).click()
  await page.locator('.course-section .course-menu summary').click()
  await page.getByRole('button', { name: 'Копировать из другого курса' }).click()
  const dialog = page.getByRole('dialog', { name: 'Копировать из другого курса' })
  await dialog.getByRole('button', { name: 'Исходный курс' }).click()
  await dialog.getByRole('button', { name: /Проверка знаний/ }).click()
  await expect(dialog.getByText('Как действовать при ошибке?')).toBeVisible()
  await expect(dialog.getByText('Опишите порядок проверки.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Создать копию' }).click()
  await expect(dialog).toHaveCount(0)
  expect(copiedItemId).toBe('source-test-item')
})

test('editor saves a knowledge article with structured text', async ({ page }) => {
  page.on('pageerror', error => console.error('Browser error:', error.message))
  let savedBody: unknown
  const article = { id: 'article-1', folder_id: 'folder-1', title: 'Инструкция', summary: '',
    body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Начало' }] }] },
    row_version: 1, updated_at: '2026-11-25T12:00:00Z' }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/knowledge/articles/article-1') && route.request().method() === 'PUT') {
      savedBody = route.request().postDataJSON().body
      return route.fulfill({ json: { ...article, body: savedBody, row_version: 2 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Инструкция', exact: true }).dblclick()
  await page.locator('.article-editor [contenteditable="true"]').click({ button: 'right' })
  await expect(page.getByLabel('Действия с текстом').getByRole('button', { name: 'Таблица', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.article-editor [contenteditable="true"]').fill('Обновлённый текст')
  await page.locator('.article-editor [contenteditable="true"]').press('ControlOrMeta+A')
  await page.getByRole('button', { name: 'Жирный' }).click()
  await page.getByRole('combobox', { name: 'Шрифт', exact: true }).selectOption('Arial')
  await page.getByRole('button', { name: 'По центру' }).click()
  await page.getByRole('button', { name: 'Увеличить отступ' }).click()
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => JSON.stringify(savedBody)).toContain('Обновлённый текст')
  await expect.poll(() => JSON.stringify(savedBody)).toContain('"type":"bold"')
  await expect.poll(() => JSON.stringify(savedBody)).toContain('"fontFamily":"Arial"')
  await expect.poll(() => JSON.stringify(savedBody)).toContain('"textAlign":"center"')
  await expect.poll(() => JSON.stringify(savedBody)).toContain('"indentLevel":1')
})

test('article editor keeps headings and ordinary paragraphs together', async ({ page }) => {
  let savedBody: { content?: { type: string; content?: { text?: string }[] }[] } | undefined
  const article = { id: 'article-headings', folder_id: 'folder-1', title: 'Инструкция', summary: '',
    body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1 }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/knowledge/articles/article-headings') && route.request().method() === 'PUT') {
      savedBody = route.request().postDataJSON().body
      return route.fulfill({ json: { ...article, body: savedBody, row_version: 2 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Инструкция', exact: true }).dblclick()
  const editor = page.locator('.article-editor [contenteditable="true"]')
  await editor.click()
  await page.keyboard.type('Первый заголовок')
  await page.locator('.editor-tool-group .glass-select-trigger').first().click()
  await page.getByRole('listbox', { name: 'Стиль абзаца' }).getByRole('option', { name: 'Заголовок 2' }).click()
  await expect(editor.locator('h2')).toHaveText('Первый заголовок')
  await editor.locator('h2').click()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: 'Новый абзац' }).click()
  await page.keyboard.type('Обычный абзац')
  await expect(editor.locator('p').first()).toHaveText('Обычный абзац')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Второй заголовок')
  await page.locator('.editor-tool-group .glass-select-trigger').first().click()
  await page.getByRole('listbox', { name: 'Стиль абзаца' }).getByRole('option', { name: 'Заголовок 3' }).click()
  await expect(editor.locator('h3')).toHaveText('Второй заголовок')
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => savedBody?.content?.filter(node => node.content?.some(child => child.text?.trim())).map(node => node.type)).toEqual(['heading', 'paragraph', 'heading'])
})

test('editor uploads and saves an image inside an article', async ({ page }) => {
  let savedBody: unknown
  const article = { id: 'article-image', folder_id: 'folder-1', title: 'Схема', summary: '',
    body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1 }
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/media/upload')) return route.fulfill({ status: 201, json: { id: '12345678-1234-1234-1234-123456789abc' } })
    if (path.endsWith('/admin/knowledge/articles/article-image') && route.request().method() === 'PUT') {
      savedBody = route.request().postDataJSON().body
      return route.fulfill({ json: { ...article, body: savedBody, row_version: 2 } })
    }
    if (path.endsWith('/media/12345678-1234-1234-1234-123456789abc')) return route.fulfill({
      status: 200, contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=', 'base64'),
    })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Схема' }).dblclick()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Вставка' }).click()
  await page.getByRole('button', { name: 'Изображение' }).click()
  await (await chooser).setFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=', 'base64') })
  await expect(page.locator('.article-editor img[data-type="article-image"]')).toHaveAttribute('src',
    '/education-next/api/media/12345678-1234-1234-1234-123456789abc')
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => JSON.stringify(savedBody)).toContain('"type":"articleImage"')
})

test('article autosave shows a failed save and allows retry', async ({ page }) => {
  let saves = 0
  const article = { id: 'article-1', folder_id: 'folder-1', title: 'Инструкция', summary: '',
    body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1, updated_at: '2026-11-25T12:00:00Z' }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/knowledge/articles/article-1') && route.request().method() === 'PUT') {
      saves++
      return saves === 1 ? route.fulfill({ status: 503, json: { detail: 'Temporary failure' } })
        : route.fulfill({ json: { ...article, body: route.request().postDataJSON().body, row_version: 2 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Инструкция', exact: true }).dblclick()
  await page.locator('.article-editor [contenteditable="true"]').fill('Текст для автосохранения')
  await expect(page.locator('.article-page [role="alert"]')).toContainText('Автосохранение не удалось')
  await page.getByRole('button', { name: 'К папке' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Отмена' }).click()
  await expect(page.locator('.article-editor [contenteditable="true"]')).toContainText('Текст для автосохранения')
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => saves).toBe(2)
  await expect(page.locator('.article-page [role="status"]')).toHaveText('Сохранено')
})

test('knowledge article renders a live Google document inside the app', async ({ page }) => {
  const article = { id: 'article-google', folder_id: 'folder-1', title: 'Регламент', summary: '',
    body: { type: 'doc', content: [{ type: 'google_document', attrs: {
      fileId: 'doc123456', sourceUrl: 'https://docs.google.com/document/d/doc123456/edit',
    } }] }, row_version: 1, updated_at: '2026-11-25T12:00:00Z' }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [article],
    } })
    if (path.endsWith('/google/articles/article-google/documents/doc123456/images/image-1'))
      return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2cAAAAASUVORK5CYII=', 'base64') })
    if (path.endsWith('/google/articles/article-google/documents/doc123456')) return route.fulfill({ json: {
      title: 'Исходный регламент', revision_id: 'google-rev-1', fetched_at: '2026-11-26T00:00:00Z',
      blocks: [{ type: 'paragraph', style: 'HEADING_1', text: 'Правила работы' },
        { type: 'paragraph', style: 'NORMAL_TEXT', text: 'Первый пункт', list_marker: '1.', list_level: 0 },
        { type: 'paragraph', style: 'NORMAL_TEXT', text: 'Второй пункт', list_marker: '2.', list_level: 0 },
        { type: 'paragraph', style: 'NORMAL_TEXT', text: 'Текст из Google Docs', alignment: 'CENTER',
          line_spacing: 150, space_above_pt: 12, runs: [{ text: 'Текст из Google Docs', bold: true,
            italic: false, underline: false, link: '', font_family: 'Arial', font_size_pt: 16, color: '#ff0000', highlight: '#ffff00' }] },
        { type: 'paragraph', style: 'NORMAL_TEXT', text: '[Изображение]', runs: [
          { text: '[Изображение]', image_object_id: 'image-1', width_pt: 120, height_pt: 60, alt: 'Схема' }] },
        { type: 'table', rows: [['Выделено']], cells: [[{ row_span: 1, column_span: 2,
          background: '#00ff00', blocks: [{ type: 'paragraph', style: 'NORMAL_TEXT', text: 'Выделено',
            runs: [{ text: 'Выделено', bold: true, italic: false, underline: false, link: '' }] }] }]] },
        ...Array.from({ length: 80 }, (_, index) => ({ type: 'paragraph', style: 'NORMAL_TEXT', text: `Длинный пункт ${index + 1}` }))],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Регламент', exact: true }).dblclick()
  await expect(page.getByRole('button', { name: 'К папке' })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Регламенты' })).toHaveCount(0)
  await expect(page.locator('.article-editor .tiptap')).toBeVisible()
  await expect(page.locator('.article-editor .rm-page-break')).toHaveCount(0)
  await expect(page.locator('.google-embed')).toContainText('Текст из Google Docs')
  await expect(page.locator('.google-embed')).toContainText('Исходный регламент')
  await expect(page.locator('.google-document-text h1')).toHaveText('Правила работы')
  await expect(page.locator('.google-list-marker')).toHaveText(['1.', '2.'])
  const paragraph = page.locator('.google-document-text p').filter({ hasText: 'Текст из Google Docs' })
  await expect(paragraph).toHaveCSS('text-align', 'center')
  await expect(paragraph).toHaveCSS('line-height', '32px')
  await expect(paragraph.locator('span')).toHaveCSS('color', 'rgb(255, 0, 0)')
  await expect(page.locator('.google-document-text img[alt="Схема"]')).toHaveAttribute('src',
    '/education-next/api/google/articles/article-google/documents/doc123456/images/image-1')
  await expect.poll(() => page.locator('.google-document-text img[alt="Схема"]').evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const cell = page.locator('.google-document-text table td')
  await expect(cell).toHaveAttribute('colspan', '2')
  await expect(cell).toHaveCSS('background-color', 'rgb(0, 255, 0)')
  await expect(cell.locator('strong')).toHaveText('Выделено')
  const documentText = page.locator('.google-document-text')
  await expect.poll(() => documentText.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true)
  await documentText.evaluate(element => { element.scrollTop = element.scrollHeight })
  expect(await documentText.evaluate(element => element.scrollTop > 0)).toBe(true)
  await expect(documentText.getByText('Длинный пункт 80')).toHaveCount(1)
  const embedWidth = await page.locator('.google-embed').evaluate(element => element.getBoundingClientRect().width)
  expect(embedWidth).toBeLessThanOrEqual(920)
})

test('a long knowledge article stays continuous and uses available width', async ({ page }) => {
  const paragraphs = Array.from({ length: 75 }, (_, index) => ({
    type: 'paragraph', content: [{ type: 'text', text: `Пункт ${index + 1}. ${'Содержание документа для проверки страницы. '.repeat(3)}` }],
  }))
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }],
      articles: [{ id: 'article-pages', folder_id: 'folder-1', title: 'Большой регламент', summary: '',
        body: { type: 'doc', content: paragraphs }, row_version: 1 }],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Большой регламент' }).dblclick()
  await expect(page.locator('.article-editor .rm-page-break')).toHaveCount(0)
  await expect(page.locator('.article-editor .rm-page-number')).toHaveCount(0)
  await expect.poll(() => page.locator('.article-page').evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(1000)
  await expect(page.locator('.article-editor .tiptap')).toContainText('Пункт 75.')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.locator('.article-page').evaluate(element => element.getBoundingClientRect().width)).toBeLessThan(390)
  await page.locator('.article-editor .tiptap p').first().click()
  await page.keyboard.type('Мобильный ')
  await expect(page.locator('.article-editor .tiptap p').first()).toContainText('Мобильный')
})

test('editor reads and searches a saved knowledge revision', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [
      { id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 2, revision_count: 1 },
    ] } })
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [
      { id: 'rev-1', number: 1, date: '2026-11-26', description: 'Первая редакция', published_at: '2026-11-26T00:00:00Z', completion_mode: 'acknowledge', test_id: null },
    ] })
    if (path.endsWith('/admin/knowledge/revisions/rev-1')) return route.fulfill({ json: {
      id: 'rev-1', article_id: 'article-1', number: 1, date: '2026-11-26', description: 'Первая редакция',
      body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Исторический текст' }] },
        { type: 'google_document', attrs: { fileId: 'doc123456', snapshot: {
          text: 'Сохранённый Google текст', fetched_at: '2026-11-26T00:00:00Z', revision_id: 'g-1',
        } } }] },
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'История редакций статьи «Регламент»: 1' }).click()
  await expect(page.getByRole('button', { name: 'К статье' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Создать редакцию' }).click()
  const createRevision = page.getByRole('dialog', { name: 'Создание редакции' })
  await expect(createRevision).toBeVisible()
  await createRevision.getByRole('textbox', { name: 'Название редакции' }).fill('Обновление регламента')
  await createRevision.getByRole('radio', { name: 'Полный тест после чтения' }).check()
  await expect(createRevision.getByRole('radio', { name: 'Полный тест после чтения' })).toBeChecked()
  await createRevision.getByRole('button', { name: 'Закрыть' }).click()
  await expect(createRevision).toHaveCount(0)
  await page.getByRole('button', { name: 'Просмотреть редакцию' }).click()
  await expect(page.getByText('Исторический текст')).toBeVisible()
  await expect(page.getByText('Сохранённый Google текст')).toBeVisible()
  await page.getByRole('textbox', { name: 'Поиск в сохранённой редакции' }).fill('Google текст')
  await expect(page.getByRole('status')).toHaveText('Найдено в редакции')
})

test('old revisions link opens its article and historical revision', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc' }, row_version: 2, revision_count: 1 }],
    } })
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [
      { id: 'rev-1', number: 1, date: '2026-11-26', description: 'Первая редакция', published_at: '2026-11-26T00:00:00Z', completion_mode: 'acknowledge', test_id: null },
    ] })
    if (path.endsWith('/admin/knowledge/revisions/rev-1')) return route.fulfill({ json: {
      id: 'rev-1', article_id: 'article-1', number: 1, date: '2026-11-26', description: 'Первая редакция',
      body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Сохранённый текст' }] }] },
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/?section=revisions&article=article-1&revision=rev-1')
  await expect(page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' })).toHaveClass(/active/)
  await expect(page.getByText('Сохранённый текст')).toBeVisible()
})

test('old revisions link without an article opens knowledge search', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [], articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/?section=revisions', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Прежний раздел редакций находится внутри статей.')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Поиск в Базе знаний' })).toHaveAttribute('placeholder', 'Поиск по всей Базе знаний')
})

test('administrator withdraws a revision while keeping its history visible', async ({ page }) => {
  let withdrawn = false
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [
      { id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 2 },
    ] } })
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions/rev-1/withdraw')) {
      const payload = route.request().postDataJSON() as { reason: string; confirmed: boolean }
      expect(payload).toEqual({ reason: 'Опубликована ошибочно', confirmed: true })
      withdrawn = true
      return route.fulfill({ json: { id: 'rev-1', deleted_at: '2026-11-26T12:00:00Z', delete_reason: payload.reason } })
    }
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [
      { id: 'rev-1', number: 1, date: '2026-11-26', description: 'Первая редакция',
        published_at: '2026-11-26T00:00:00Z', completion_mode: 'acknowledge', test_id: null },
    ] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Регламент' }).dblclick()
  await page.getByRole('button', { name: /История редакций и кампании/ }).click()
  await page.getByRole('button', { name: 'Удалить редакцию' }).click()
  await page.getByRole('dialog', { name: 'Введите причину' }).locator('textarea').fill('Опубликована ошибочно')
  await page.getByRole('dialog', { name: 'Введите причину' }).getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByText('Удалена · Опубликована ошибочно')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Назначить обновление' })).toHaveCount(0)
  expect(withdrawn).toBe(true)
})

test('teacher opens a knowledge article revision and can assign without editing', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1, revision_count: 1 }],
    } })
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [
      { id: 'rev-1', number: 1, date: '2026-11-26', description: 'Новая версия', published_at: '2026-11-26T00:00:00Z', completion_mode: 'acknowledge', test_id: null },
    ] })
    if (path.startsWith('/education-next/api/admin/campaigns')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  const navigation = page.getByRole('navigation', { name: 'Разделы админки' })
  await expect(navigation.getByRole('button')).toHaveCount(5)
  await navigation.getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Регламент' }).dblclick()
  await page.getByRole('button', { name: /История редакций и кампании/ }).click()
  await expect(page.getByRole('heading', { name: 'Редакции статьи' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Выпустить редакцию' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Назначить обновление' })).toBeVisible()
})

test('editor selects a course test as the source for a new knowledge revision', async ({ page }) => {
  let selectedTest = ''
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [
      { id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1 },
    ] } })
    if (path.endsWith('/admin/knowledge/test-sources')) return route.fulfill({ json: [
      { id: 'test-from-course', title: 'Проверка знаний', source: 'course', source_title: 'Вводный курс' },
    ] })
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions') && route.request().method() === 'POST') {
      selectedTest = route.request().postDataJSON().copy_test_id
      return route.fulfill({ json: { id: 'revision-created', number: 1, title: 'Редакция 1', date: '2026-12-15', description: 'Обновление', completion_mode: 'full_test', test_id: null } })
    }
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Регламент' }).dblclick()
  await page.getByRole('button', { name: /История редакций и кампании/ }).click()
  await page.getByRole('button', { name: 'Создать редакцию' }).click()
  const modal = page.getByRole('dialog', { name: 'Создание редакции' })
  await modal.getByRole('textbox', { name: 'Название редакции' }).fill('Редакция 1')
  await modal.getByRole('textbox', { name: 'Дата редакции' }).fill('15.12.2026')
  await modal.getByRole('textbox', { name: 'Дата редакции' }).press('Enter')
  await modal.getByRole('textbox', { name: 'Что изменилось' }).fill('Обновление')
  await modal.getByRole('radio', { name: 'Полный тест после чтения' }).check()
  await modal.getByRole('tab', { name: 'Курсы' }).click()
  await modal.getByRole('textbox', { name: 'Поиск теста в курсах' }).fill('Вводный')
  await modal.getByRole('option', { name: /Проверка знаний/ }).click()
  await modal.getByRole('button', { name: 'Выпустить редакцию' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите выпуск редакции' }).getByRole('button', { name: 'Выпустить редакцию' }).click()
  await expect.poll(() => selectedTest).toBe('test-from-course')
})

test('editor saves a private article test draft before publishing its revision', async ({ page }) => {
  let draftCreated = false
  let publishedDraft = ''
  let draftTest = { id: 'draft-test-1', title: 'Тест редакции: Регламент', summary: '', time_limit_minutes: null,
    max_attempts: 1, min_correct: 0, reward_points: 0, correction_days: 7, shuffle_questions: false,
    shuffle_options: false, show_results: true, row_version: 1, questions: [] as Record<string, unknown>[] }
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }], articles: [
      { id: 'article-1', folder_id: 'folder-1', title: 'Регламент', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1 },
    ] } })
    if (path.endsWith('/admin/knowledge/test-sources')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/knowledge/articles/article-1/draft-tests')) {
      if (method === 'POST') { draftCreated = true; return route.fulfill({ status: 201, json: { id: draftTest.id, title: draftTest.title } }) }
      return route.fulfill({ json: draftCreated ? [{ id: draftTest.id, title: draftTest.title, updated_at: '2026-12-15T12:00:00Z' }] : [] })
    }
    if (path.endsWith('/admin/tests/draft-test-1')) {
      if (method === 'PUT') { draftTest = { ...route.request().postDataJSON(), row_version: 2 }; return route.fulfill({ json: draftTest }) }
      return route.fulfill({ json: draftTest })
    }
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions') && method === 'POST') {
      publishedDraft = route.request().postDataJSON().draft_test_id
      return route.fulfill({ status: 201, json: { id: 'revision-1', number: 1, title: 'Редакция 1', date: '2026-12-15', description: 'Обновление', completion_mode: 'full_test', test_id: draftTest.id } })
    }
    if (path.endsWith('/admin/knowledge/articles/article-1/revisions')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Регламенты' }).dblclick()
  await page.getByRole('button', { name: 'Статья Регламент' }).dblclick()
  await page.getByRole('button', { name: /История редакций и кампании/ }).click()
  await page.getByRole('button', { name: 'Создать редакцию' }).click()
  const modal = page.getByRole('dialog', { name: 'Создание редакции' })
  await modal.getByRole('radio', { name: 'Полный тест после чтения' }).check()
  await modal.getByRole('button', { name: 'Создать новый тест' }).click()
  await expect(page.getByRole('textbox', { name: 'Название теста' })).toBeVisible()
  await page.getByRole('button', { name: 'Добавить вопрос' }).click()
  await page.getByRole('textbox', { name: 'Формулировка вопроса 1' }).fill('Понятен регламент?')
  await page.getByRole('textbox', { name: 'Вариант 1' }).fill('Да')
  await page.getByRole('textbox', { name: 'Вариант 2' }).fill('Нет')
  await page.getByRole('button', { name: 'Сохранить тест' }).click()
  await expect.poll(() => draftTest.questions.length).toBe(1)
  await page.getByRole('dialog', { name: 'Редактор теста редакции' }).getByRole('button', { name: 'К созданию редакции' }).click()
  await expect(page.getByRole('dialog', { name: 'Редактор теста редакции' })).toHaveCount(0)
  await expect(modal.getByText('Тест редакции: Регламент')).toBeVisible()
  expect(publishedDraft).toBe('')
  await modal.getByRole('textbox', { name: 'Название редакции' }).fill('Редакция 1')
  await modal.getByRole('textbox', { name: 'Дата редакции' }).fill('15.12.2026')
  await modal.getByRole('textbox', { name: 'Дата редакции' }).press('Enter')
  await modal.getByRole('textbox', { name: 'Что изменилось' }).fill('Обновление')
  await modal.getByRole('button', { name: 'Выпустить редакцию' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите выпуск редакции' }).getByRole('button', { name: 'Отмена' }).click()
  expect(publishedDraft).toBe('')
  await modal.getByRole('button', { name: 'Выпустить редакцию' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите выпуск редакции' }).getByRole('button', { name: 'Выпустить редакцию' }).click()
  await expect.poll(() => publishedDraft).toBe('draft-test-1')
})

test('editor embeds a RUTUBE video inside a knowledge article', async ({ page }) => {
  const article = { id: 'article-1', folder_id: 'folder-1', title: 'Видеоинструкция', summary: '',
    body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1, updated_at: '2026-11-25T12:00:00Z' }
  let saved: Record<string, unknown> | undefined
  await page.route('https://rutube.ru/**', route => route.fulfill({ body: '' }))
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Инструкции', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/media/rutube')) return route.fulfill({ status: 201, json: { id: 'asset-1', kind: 'video', title: 'Видео RUTUBE', source_type: 'rutube' } })
    if (path.endsWith('/media/asset-1/info')) return route.fulfill({ json: { id: 'asset-1', kind: 'video', title: 'Видео RUTUBE', source_type: 'rutube', embed_url: 'https://rutube.ru/play/embed/abc123/', file_url: null } })
    if (path.endsWith('/admin/knowledge/articles/article-1') && route.request().method() === 'PUT') {
      saved = route.request().postDataJSON().body
      return route.fulfill({ json: { ...article, body: saved, row_version: 2 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Инструкции', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Видеоинструкция', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Вставка' }).click()
  await page.getByRole('button', { name: 'Видео RUTUBE' }).click()
  await page.getByRole('textbox', { name: 'Ссылка на видео RUTUBE' }).fill('https://rutube.ru/video/abc123/')
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page.getByTitle('Видео RUTUBE')).toBeVisible()
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => JSON.stringify(saved)).toContain('"type":"mediaEmbed"')
})

test('editor groups videos and sets a server-video watch threshold', async ({ page }) => {
  const article = { id: 'article-videos', folder_id: 'folder-1', title: 'Плейлист', summary: '',
    body: { type: 'doc', content: [
      { type: 'mediaEmbed', attrs: { assetId: 'video-1', caption: 'Первое видео' } },
      { type: 'mediaEmbed', attrs: { assetId: 'video-2', caption: 'Второе видео' } },
    ] }, row_version: 1, updated_at: '2026-11-25T12:00:00Z' }
  let saved: Record<string, unknown> | undefined
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/knowledge') && route.request().method() === 'GET') return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Инструкции', description: '' }], articles: [article],
    } })
    if (path.endsWith('/admin/media/upload')) return route.fulfill({ json: { id: 'video-replaced' } })
    if (path.endsWith('/media/video-replaced/info')) return route.fulfill({ json: {
      id: 'video-replaced', kind: 'video', source_type: 'upload', title: 'Новое видео',
      duration_seconds: 30, file_url: null, embed_url: null,
    } })
    if (path.endsWith('/media/video-1/info') || path.endsWith('/media/video-2/info')) return route.fulfill({ json: {
      id: path.includes('video-1') ? 'video-1' : 'video-2', kind: 'video', source_type: 'upload',
      title: 'Видео', duration_seconds: 120, file_url: null, embed_url: null,
    } })
    if (path.endsWith('/admin/knowledge/articles/article-videos') && route.request().method() === 'PUT') {
      saved = route.request().postDataJSON().body
      return route.fulfill({ json: { ...article, body: saved, row_version: 2 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Инструкции', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Статья Плейлист', exact: true }).dblclick()
  await page.getByRole('button', { name: 'Выше', exact: true }).nth(1).click()
  await expect(page.getByRole('textbox', { name: 'Описание', exact: true }).first()).toHaveValue('Второе видео')
  await expect(page.getByRole('button', { name: 'Ниже', exact: true }).first()).toBeEnabled()
  await page.getByRole('button', { name: 'Ниже', exact: true }).first().click()
  await expect(page.getByRole('textbox', { name: 'Описание', exact: true }).first()).toHaveValue('Первое видео')
  await page.getByRole('combobox', { name: 'Подтверждение просмотра' }).first().selectOption('watch')
  await page.getByRole('spinbutton', { name: 'Порог просмотра, %' }).fill('80')
  await page.getByRole('textbox', { name: 'Плейлист' }).first().fill('Вводный курс')
  await page.getByRole('textbox', { name: 'Плейлист' }).nth(1).fill('Вводный курс')
  await page.getByRole('button', { name: 'Сохранить статью' }).click()
  await expect.poll(() => JSON.stringify(saved)).toContain('"watchThresholdPercent":80')
  expect(JSON.stringify(saved)).toContain('"playlistName":"Вводный курс"')
  await page.locator('.media-embed input[type="file"]').first().setInputFiles({
    name: 'replacement.mp4', mimeType: 'video/mp4', buffer: Buffer.from('mock-video-upload'),
  })
  await expect(page.getByText('Новое видео', { exact: true })).toBeVisible()
  await expect.poll(() => JSON.stringify(saved)).toContain('"assetId":"video-replaced"')
})

test('editor creates a course article and returns to its program', async ({ page }) => {
  const course = { id: 'course-1', title: 'Вводный курс', description: '', mode: 'free', status: 'draft', row_version: 2, updated_at: '2026-11-25T12:00:00Z', sections: [
    { id: 'section-1', title: 'Основы', position: 0, items: [] as Record<string, unknown>[] },
  ] }
  const article = { id: 'article-1', title: 'Правила', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] }, row_version: 1 }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    if (path.endsWith('/sections/section-1/articles') && route.request().method() === 'POST') {
      course.row_version = 3
      course.sections[0].items.push({ id: 'item-1', kind: 'article', article_id: 'article-1', test_id: null, title: 'Правила', position: 0, required: true })
      return route.fulfill({ json: { ...course.sections[0].items[0], row_version: 3 }, status: 201 })
    }
    if (path.endsWith('/articles/article-1') && route.request().method() === 'GET') return route.fulfill({ json: article })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Вводный курс/ }).click()
  await page.locator('.course-section').getByText('Добавить', { exact: true }).click()
  await page.getByRole('button', { name: 'Добавить статью' }).click()
  await page.locator('.title-form').getByRole('textbox', { name: 'Название' }).fill('Правила')
  await page.locator('.title-form').getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('button', { name: 'К программе курса' })).toBeVisible()
  await page.getByRole('button', { name: 'К программе курса' }).click()
  await expect(page.getByRole('button', { name: 'Правила', exact: true })).toBeVisible()
})

test('editor makes a course available from its action menu', async ({ page }) => {
  const course = { id: 'course-1', title: 'Проверочный курс', description: '', mode: 'free', status: 'draft', row_version: 2,
    updated_at: '2026-12-11T12:00:00Z', sections: [{ id: 'section-1', title: 'Материалы', position: 0,
      items: [{ id: 'item-1', kind: 'article', article_id: 'article-1', test_id: null, title: 'Статья', position: 0, required: false }] }] }
  let activated = false
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    if (path.endsWith('/admin/courses/course-1/activate')) {
      expect(route.request().postDataJSON()).toEqual({ row_version: 2, confirmed: true })
      activated = true
      return route.fulfill({ json: { status: 'active', row_version: 3 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Проверочный курс/ }).click()
  await page.locator('.course-actions .course-menu summary').click()
  await page.getByRole('button', { name: 'Сделать доступным' }).click()
  await expect(page.getByRole('dialog', { name: 'Подтверждение активации курса' })).toHaveCount(0)
  await expect(page.getByText('Доступен для назначения')).toBeVisible()
  expect(activated).toBe(true)
  await page.getByRole('button', { name: 'К курсам' }).click()
  await expect(page.getByRole('row', { name: /Проверочный курс/ })).not.toContainText('Черновик')
})

test('learner opens assigned course and confirms its article', async ({ page }) => {
  let status = 'not_started'
  let completed = false
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', title: 'Вводный курс', target_type: 'course', status, due_at: null, is_overdue: false }] })
    if (path.endsWith('/my/assignments/assignment-1') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'assignment-1', title: 'Вводный курс', status, target_type: 'course', due_at: null,
      required_total: 1, required_done: completed ? 1 : 0,
      course: { title: 'Вводный курс', description: '', mode: 'free', sections: [{ id: 'section-1', title: 'Основы', items: [{
        id: 'item-1', kind: 'article', title: 'Правила', required: true, completed, locked: false,
        article: { id: 'article-1', summary: '', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Текст правил' }] }] } },
      }] }] },
    } })
    if (path.endsWith('/my/assignments/assignment-1/start')) { status = 'in_progress'; return route.fulfill({ json: { status } }) }
    if (path.endsWith('/my/assignments/assignment-1/items/item-1/acknowledge')) {
      completed = true; status = 'completed'; return route.fulfill({ json: { completed: true, assignment_status: status } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('row', { name: /Вводный курс/ }).click()
  await expect(page.locator('.learning-detail-heading')).toHaveCSS('border-width', '0px')
  await page.screenshot({ path: 'test-results/learning-detail-glass.png', fullPage: true })
  await page.getByRole('button', { name: 'Начать обучение' }).click()
  await page.getByRole('button', { name: /Правила/ }).click()
  await expect(page.getByText('Текст правил')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Вводный курс' })).toHaveCount(0)
  await expect(page.locator('.learning-meta')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Начать обучение' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'К программе' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Ознакомился' }).click()
  await expect(page.locator('.learning-revision-state .learning-status')).toHaveText('Завершено')
  await expect(page.locator('.learning-progress-pill')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Правила Завершено/ })).toBeVisible()
})

test('learner opens a course test and sees questions, answer images and styled choices', async ({ page }) => {
  let status = 'not_started'
  let assignmentStarts = 0
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', title: 'Курс с тестом', target_type: 'course', status, due_at: null, is_overdue: false }] })
    if (path.endsWith('/my/assignments/assignment-1') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'assignment-1', title: 'Курс с тестом', status, target_type: 'course', due_at: null,
      required_total: 1, required_done: 0, progress_total: 1, progress_done: 0,
      course: { title: 'Курс с тестом', description: '', mode: 'free', sections: [{ id: 'section-1', title: 'Проверка', items: [{
        id: 'item-1', kind: 'test', title: 'Тест с иллюстрацией', required: true, completed: false, locked: false, test_id: 'test-1', article: null,
      }] }] },
    } })
    if (path.endsWith('/my/assignments/assignment-1/start')) { assignmentStarts++; status = 'in_progress'; return route.fulfill({ json: { status } }) }
    if (path.endsWith('/my/assignments/assignment-1/items/item-1/attempts')) return route.fulfill({ status: 201, json: {
      id: 'attempt-1', attempt_no: 1, status: 'in_progress', deadline_at: null, correction_deadline_at: null,
      questions: [{ id: 'question-1', kind: 'single', prompt: 'Выберите правильный ответ', required: true,
        image_asset_id: 'question-image', options: [
          { id: 'option-1', text: 'Первый вариант', image_asset_id: 'option-image' },
          { id: 'option-2', text: 'Второй вариант', image_asset_id: null },
        ], answer: null, correction_required: false, review_comment: null }],
    } })
    if (path.endsWith('/my/attempts/attempt-1/submit')) return route.fulfill({ json: { status: 'passed', correct_count: 1, auto_count: 1 } })
    if (path.includes('/media/')) {
      const question = path.endsWith('/question-image')
      const label = question ? 'Иллюстрация к вопросу' : 'Иллюстрация к ответу'
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240"><rect width="480" height="240" rx="18" fill="${question ? '#ede4d9' : '#e9e3da'}"/><rect x="28" y="28" width="424" height="184" rx="12" fill="#fffaf4" stroke="#d8c6b6"/><circle cx="98" cy="93" r="24" fill="#b45e3b"/><path d="M65 177l78-54 57 42 47-31 85 43" fill="none" stroke="#b45e3b" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><text x="245" y="83" fill="#633e2e" font-size="20" font-family="Arial">${label}</text></svg>` })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('row', { name: /Курс с тестом/ }).click()
  await page.getByRole('button', { name: /Тест с иллюстрацией/ }).click()
  await expect(page.getByRole('heading', { name: 'Тест с иллюстрацией' })).toHaveCount(1)
  expect(assignmentStarts).toBe(1)
  await page.getByRole('button', { name: 'Начать тест' }).click()
  await expect(page.getByRole('heading', { name: 'Выберите правильный ответ' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Изображение вопроса 1' })).toBeVisible()
  expect(await page.getByRole('img', { name: 'Изображение вопроса 1' }).evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(100)
  expect(parseFloat(await page.locator('.test-attempt-question-image').evaluate(node => getComputedStyle(node).marginBottom))).toBeGreaterThanOrEqual(20)
  const first = page.getByRole('checkbox', { name: /Первый вариант/ })
  await expect(first).toBeVisible()
  await expect(page.getByRole('img', { name: 'Изображение варианта 1' })).toBeVisible()
  await page.locator('.test-attempt-option').first().click()
  await expect(first).toBeChecked()
  await expect(page.locator('.test-attempt-option').first()).toHaveCSS('background-color', 'rgb(247, 233, 220)')
  await page.screenshot({ path: 'test-results/learner-test-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('checkbox', { name: /Второй вариант/ })).toBeVisible()
  await page.locator('.test-attempt-option').nth(1).click()
  await expect(first).toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
  await page.screenshot({ path: 'test-results/learner-test-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Отправить ответы' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('heading', { name: 'Отлично, тест сдан!' })).toBeVisible()
  await expect(page.locator('.test-attempt').getByRole('button', { name: 'Назад' })).toHaveCount(0)
})

test('standalone article connects video watch after assignment start', async ({ page }) => {
  let status = 'not_started'
  let watchReads = 0
  const article = { id: 'article-1', title: 'Видео', summary: '', body: { type: 'doc', content: [
    { type: 'mediaEmbed', attrs: { assetId: 'video-1', completionMode: 'watch', watchThresholdPercent: 90 } },
  ] } }
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', title: 'Видео', target_type: 'course_article', status, due_at: null, is_overdue: false }] })
    if (path.endsWith('/my/assignments/assignment-1') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'assignment-1', title: 'Видео', status, target_type: 'course_article', due_at: null, article,
    } })
    if (path.endsWith('/my/assignments/assignment-1/start')) { status = 'in_progress'; return route.fulfill({ json: { status } }) }
    if (path.endsWith('/media/video-1/info')) return route.fulfill({ json: {
      id: 'video-1', kind: 'video', source_type: 'upload', title: 'Видео', file_url: '/video.mp4', embed_url: null, duration_seconds: 3,
    } })
    if (path.endsWith('/my/assignments/assignment-1/media/video-1/watch')) {
      watchReads++
      return route.fulfill({ json: { percent: 0, threshold: 90, complete: false } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('row', { name: /Видео/ }).click()
  await expect(page.getByRole('heading', { name: 'Видео' })).toHaveCount(1)
  await expect(page.locator('.learning-meta')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Начать обучение' })).toBeVisible()
  expect(watchReads).toBe(0)
  await page.getByRole('button', { name: 'Начать обучение' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Просмотрено: 0%' })).toBeVisible()
  expect(watchReads).toBe(1)
})

test('optional course counts an opened article and waits for explicit completion', async ({ page }) => {
  let viewed = false
  let status = 'in_progress'
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', title: 'Свободный курс', target_type: 'course', status, due_at: '2026-12-18T16:36:26+03:00', is_overdue: false }] })
    if (path.endsWith('/my/assignments/assignment-1') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'assignment-1', title: 'Свободный курс', status, target_type: 'course', due_at: '2026-12-18T16:36:26+03:00',
      required_total: 0, required_done: 0, progress_total: 1, progress_done: viewed ? 1 : 0,
      course: { title: 'Свободный курс', description: '', mode: 'free', sections: [{ id: 'section-1', title: 'Раздел', items: [{
        id: 'item-1', kind: 'article', title: 'Материал', required: false, completed: viewed, locked: false,
        article: { id: 'article-1', summary: '', body: { type: 'doc', content: [{ type: 'paragraph' }] } },
      }] }] },
    } })
    if (path.endsWith('/my/assignments/assignment-1/items/item-1/view')) {
      viewed = true; return route.fulfill({ json: { completed: true, assignment_status: status } })
    }
    if (path.endsWith('/my/assignments/assignment-1/complete')) {
      status = 'completed'; return route.fulfill({ json: { status } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('row', { name: /Свободный курс/ }).click()
  const backBox = await page.getByRole('button', { name: 'К обучению' }).boundingBox()
  const titleBox = await page.getByRole('heading', { name: 'Свободный курс' }).boundingBox()
  expect(backBox && titleBox && Math.abs(titleBox.x - backBox.x) < 24 && titleBox.y >= backBox.y + backBox.height).toBeTruthy()
  await expect(page.locator('.learning-progress-pill')).toHaveCount(0)
  await expect(page.locator('.learning-revision-state span')).toHaveText(['Срок: 18.12.2026'])
  await expect(page.locator('.learning-revision-state')).not.toContainText('16:36:26')
  const headingBox = await page.locator('.learning-detail-heading').boundingBox()
  const factsBox = await page.locator('.learning-revision-state').boundingBox()
  expect(headingBox && factsBox && factsBox.y < headingBox.y).toBeTruthy()
  await expect(page.locator('.crumb')).toHaveCount(0)
  await page.getByRole('button', { name: /Материал/ }).click()
  await expect(page.getByRole('heading', { name: 'Свободный курс' })).toHaveCount(0)
  await page.getByRole('button', { name: 'К программе' }).click()
  await expect(page.locator('.learning-progress-pill')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Завершить курс' })).toBeVisible()
  await expect(page.locator('.learning-revision-state .learning-status')).toHaveText('Срок: 18.12.2026')
  await page.getByRole('button', { name: 'Завершить курс' }).click()
  await expect(page.locator('.learning-revision-state .learning-status')).toHaveText('Завершено')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.learning-revision-state span')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy()
})

test('revision test start button remains readable inside a panel', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'revision-1', title: 'Обновление', target_type: 'article_revision', status: 'in_progress', due_at: null, is_overdue: false }] })
    if (path.endsWith('/my/assignments/revision-1')) return route.fulfill({ json: {
      id: 'revision-1', title: 'Обновление', status: 'in_progress', target_type: 'article_revision', due_at: null,
      revision: { id: 'rev-1', article_title: 'Статья', number: 1, date: '2026-11-26', description: 'Проверка',
        body: { type: 'doc', content: [{ type: 'paragraph' }] }, acknowledged: true, test_id: 'test-1' },
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Обновления' }).click()
  await page.getByRole('row', { name: /Обновление/ }).click()
  await expect(page.getByRole('heading', { name: 'Обновление' })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Статья' })).toHaveCount(0)
  await expect(page.locator('.learning-revision-description')).toHaveText('Проверка')
  const descriptionBox = await page.locator('.learning-revision-description').boundingBox()
  const articleBox = await page.locator('.learning-revision .article-page').boundingBox()
  expect(descriptionBox && articleBox && Math.abs(descriptionBox.width - articleBox.width) < 2).toBeTruthy()
  const start = page.getByRole('button', { name: 'Начать тест' })
  await expect(start).toBeVisible()
  await expect(start).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(start).toHaveCSS('background-color', 'rgb(43, 39, 35)')
})

test('teacher prepares and confirms a course campaign', async ({ page }) => {
  const course = { id: 'course-1', title: 'Вводный курс', description: '', mode: 'free', status: 'active', row_version: 3,
    updated_at: '2026-11-25T12:00:00Z', sections: [] }
  let draftPayload: Record<string, unknown> | undefined
  let launched = false
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    if (path.endsWith('/admin/employees/recipients')) return route.fulfill({ json: [{ bitrix_id: 73, name: 'Ученик', can_review: false }] })
    if (path.endsWith('/admin/campaigns') && route.request().method() === 'GET') return route.fulfill({ json: launched ? [{ id: 'campaign-1', title: 'Вводный курс', status: 'active', recipient_count: 1 }] : [] })
    if (path.endsWith('/admin/campaigns') && route.request().method() === 'POST') {
      draftPayload = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { id: 'campaign-1', title: 'Вводный курс', status: 'draft', recipient_count: 1 } })
    }
    if (path.endsWith('/admin/campaigns/campaign-1/preview')) return route.fulfill({ json: {
      recipient_count: 1, example_recipient: 'Ученик', due_at: '2026-12-02T12:00:00Z',
      relative_due_is_estimate: true, task_title: 'Пройти курс «Вводный курс» — Ученик',
      task_description: 'Откройте приложение и пройдите курс до 02.12.2026.',
      duplicates_excluded: 0, duplicate_recipients: [], inactive_excluded: [], recipients: [{ bitrix_id: 73, name: 'Ученик', source: 'individual',
        due_at: '2026-12-02T12:00:00Z', task_title: 'Пройти курс «Вводный курс» — Ученик',
        task_description: 'Откройте приложение и пройдите курс до 02.12.2026.' }],
    } })
    if (path.endsWith('/admin/campaigns/campaign-1/launch')) { launched = true; return route.fulfill({ json: { id: 'campaign-1', title: 'Вводный курс', status: 'active', recipient_count: 1 } }) }
    if (path.endsWith('/admin/campaigns/campaign-1/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', employee_name: 'Ученик', employee_bitrix_id: 73, photo_url: 'https://example.com/avatar.png', status: 'in_progress', due_at: null, is_overdue: false }] })
    if (path.endsWith('/admin/review-center/assignments/assignment-1')) return route.fulfill({ json: {
      id: 'assignment-1', employee_name: 'Ученик', bitrix_id: 73, photo_url: null, position: null,
      campaign_id: 'campaign-1', campaign_title: 'Вводный курс', reviewer_names: [], confirmation_method: null,
      target_title: 'Вводный курс', target_type: 'course', status: 'in_progress', is_overdue: false,
      assigned_at: '2026-12-16T10:00:00Z', due_at: null, completed_at: null, revision_number: null,
      revision_date: null, required_total: 0, required_done: 0, progress_total: 0, progress_done: 0,
      sections: [], attempts: [], history: [],
    } })
    if (path.endsWith('/admin/campaigns/campaign-1/delivery')) return route.fulfill({ json: { jobs: [], counts: { pending: 0, sent: 0, failed: 0 } } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Вводный курс/ }).click()
  await page.locator('.course-actions .course-menu summary').click()
  await page.getByRole('button', { name: 'Назначить обучение' }).click()
  await page.getByRole('checkbox', { name: /Ученик/ }).check()
  await page.getByRole('button', { name: 'Открыть календарь: Дата и время окончания' }).click()
  const calendar = await page.locator('.campaign-due .date-time-popover').boundingBox()
  const lastDay = await page.locator('.campaign-due .date-time-grid button').last().boundingBox()
  expect(calendar && lastDay && lastDay.x + lastDay.width <= calendar.x + calendar.width - 6).toBeTruthy()
  await page.getByRole('button', { name: 'Открыть календарь: Дата и время окончания' }).click()
  await page.getByRole('textbox', { name: 'Дата и время окончания' }).fill('18.12.2026')
  await page.getByRole('textbox', { name: 'Дата и время окончания' }).press('Enter')
  await page.getByRole('textbox', { name: 'Время окончания', exact: true }).fill('16:30')
  await page.getByRole('textbox', { name: 'Время окончания', exact: true }).press('Tab')
  await page.getByRole('checkbox', { name: 'Создать задачу Bitrix24' }).check()
  await expect(page.getByRole('checkbox', { name: 'Создать задачу Bitrix24' })).toBeChecked()
  await page.getByRole('button', { name: 'Сохранить и запустить' }).click()
  await expect.poll(() => draftPayload?.recipient_bitrix_ids).toEqual([73])
  expect(draftPayload?.due_mode).toBe('absolute')
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('heading', { name: 'Кампания запущена' })).toBeVisible()
  await page.getByRole('button', { name: 'Вернуться к курсу' }).click()
  await page.getByRole('row', { name: /Вводный курс Активна 1 Открыть/ }).getByRole('button', { name: 'Открыть' }).click()
  await expect(page.locator('.campaign-active-people .campaign-people label')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/campaign-active-desktop.png', fullPage: true })
  await page.getByRole('button', { name: 'Показать назначения' }).click()
  await expect(page.getByRole('cell', { name: 'Ученик' })).toBeVisible()
  await expect(page.locator('.campaign-assignment-table')).toContainText('В процессе')
  await expect(page.locator('.campaign-assignment-table .campaign-avatar img')).toHaveAttribute('src', 'https://example.com/avatar.png')
  await expect(page.getByRole('button', { name: 'Статус доставки' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Карточка сотрудника' })).toBeVisible()
  await page.getByRole('button', { name: 'Карточка сотрудника' }).click()
  await expect(page.getByRole('dialog', { name: 'Карточка сотрудника' })).toContainText('Ученик')
  await expect(page.getByRole('dialog', { name: 'Карточка сотрудника' })).toContainText('Вводный курс')
})

test('teacher enables new employee intake on an active department campaign', async ({ page }) => {
  const course = { id: 'course-1', title: 'Вводный курс', description: '', mode: 'free', status: 'active', row_version: 3,
    updated_at: '2026-11-25T12:00:00Z', sections: [] }
  let enabled = false
  let changePayload: Record<string, unknown> | undefined
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    if (path.endsWith('/admin/campaigns') && route.request().method() === 'GET') return route.fulfill({ json: [
      { id: 'campaign-1', target_id: 'course-1', title: 'Вводный курс', status: 'active', recipient_count: 1,
        include_new_employees: enabled, has_department_rule: true },
    ] })
    if (path.endsWith('/admin/campaigns/campaign-1/new-employees')) {
      changePayload = route.request().postDataJSON()
      enabled = Boolean(changePayload?.enabled)
      return route.fulfill({ json: { id: 'campaign-1', title: 'Вводный курс', status: 'active', recipient_count: 1,
        include_new_employees: enabled, has_department_rule: true } })
    }
    if (path.endsWith('/admin/employees/recipients') || path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [] })
    return route.fulfill({ json: { jobs: [], counts: {} } })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row', { name: /Вводный курс/ }).click()
  await page.getByRole('row', { name: /Вводный курс Активна 1 Открыть/ }).getByRole('button', { name: 'Открыть' }).click()
  await expect(page.getByText('Сейчас автоматическое назначение выключено.')).toBeVisible()
  await page.getByRole('button', { name: 'Включить назначения новым сотрудникам' }).click()
  await page.getByRole('dialog', { name: 'Введите причину' }).locator('textarea').fill('Новые сотрудники этого отдела')
  await page.getByRole('dialog', { name: 'Введите причину' }).getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByText('Сейчас автоматическое назначение включено.')).toBeVisible()
  expect(changePayload?.enabled).toBe(true)
  expect(changePayload?.confirmed).toBe(true)
})

test('editor creates a test and saves a question', async ({ page }) => {
  const course = { id: 'course-1', title: 'Курс', description: '', mode: 'free', status: 'draft', row_version: 2,
    updated_at: '2026-11-25T12:00:00Z', sections: [{ id: 'section-1', title: 'Основы', position: 0, items: [] as Record<string, unknown>[] }] }
  const test = { id: 'test-1', title: 'Проверка', summary: '', time_limit_minutes: null, max_attempts: 1, min_correct: 0,
    shuffle_questions: false, shuffle_options: false, show_results: true, row_version: 1, questions: [] }
  let saved: Record<string, unknown> | undefined
  let uploaded = 0
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    if (path.endsWith('/sections/section-1/tests') && route.request().method() === 'POST') {
      course.sections[0].items.push({ id: 'item-1', kind: 'test', article_id: null, test_id: 'test-1', title: 'Проверка', position: 0, required: true })
      return route.fulfill({ status: 201, json: { ...course.sections[0].items[0], row_version: 3 } })
    }
    if (path.endsWith('/admin/tests/test-1') && route.request().method() === 'GET') return route.fulfill({ json: test })
    if (path.endsWith('/admin/tests/test-1') && route.request().method() === 'PUT') {
      saved = route.request().postDataJSON()
      return route.fulfill({ json: { ...saved, row_version: 2 } })
    }
    if (path.endsWith('/admin/media/upload')) return route.fulfill({ status: 201, json: { id: `preview-image-${++uploaded}` } })
    if (path.includes('/media/preview-image-')) return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><rect width="480" height="240" fill="#efe5da"/><circle cx="110" cy="110" r="48" fill="#b45e3b"/></svg>' })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row').filter({ has: page.getByRole('cell', { name: /^Курс(?: Черновик)?$/ }) }).click()
  await page.locator('.course-section .course-menu summary').click()
  await page.getByRole('button', { name: 'Добавить тест' }).click()
  await expect(page.getByRole('dialog', { name: 'Новый тест' })).toBeVisible()
  await expect(page.locator('.course-title-overlay')).toBeVisible()
  await page.locator('.title-form').getByRole('textbox', { name: 'Название' }).fill('Проверка')
  await page.locator('.title-form').getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.locator('.test-preview-button')).toHaveText('Предпросмотр')
  await page.getByRole('button', { name: 'Добавить вопрос' }).click()
  await expect(page.getByText('Обязательный вопрос')).toHaveCount(0)
  await expect(page.locator('.test-question-card').first().locator('.test-question-prompt')).toBeVisible()
  await expect(page.locator('.test-question-card').first().locator('.test-question-body .test-image-picker-button')).toContainText('Выбрать файл')
  await page.getByRole('textbox', { name: 'Формулировка' }).fill('Какой ответ верный?')
  await page.getByRole('textbox', { name: 'Вариант 1' }).fill('Да')
  await page.getByRole('textbox', { name: 'Вариант 2' }).fill('Нет')
  const imageFile = { name: 'preview.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') }
  await page.locator('.test-question-card').first().locator('input[type="file"]').first().setInputFiles(imageFile)
  await page.locator('.test-question-card').first().locator('input[type="file"]').nth(1).setInputFiles(imageFile)
  await expect(page.locator('.test-question-card').first().getByRole('img', { name: 'Изображение вопроса 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Копировать вопрос 1' }).click()
  await page.locator('.test-question-card').nth(1).getByRole('textbox', { name: 'Формулировка' }).fill('Копия вопроса')
  await page.getByRole('button', { name: 'Поднять вопрос 2' }).click()
  await page.getByRole('button', { name: 'Сохранить тест' }).click()
  await expect.poll(() => (saved?.questions as { prompt: string }[] | undefined)?.[0]?.prompt).toBe('Копия вопроса')
  await expect(page.getByText('Сохранено')).toBeVisible()
  await page.getByRole('button', { name: 'Предпросмотр' }).click()
  await expect(page.locator('.test-editor-panel .test-attempt-question')).toHaveCount(2)
  await expect(page.locator('.test-editor-panel .test-attempt-option').first().locator('.test-attempt-choice')).toBeVisible()
  await expect(page.locator('.test-editor-panel .test-attempt-question-image').first()).toBeVisible()
  await expect(page.locator('.test-editor-panel .test-attempt-option-image').first()).toBeVisible()
  expect(await page.locator('.test-editor-panel .test-attempt-option').first().evaluate(element => {
    const circle = element.querySelector('.test-attempt-choice')?.getBoundingClientRect()
    const content = element.querySelector('.test-attempt-option-content')?.getBoundingClientRect()
    return Boolean(circle && content && content.x > circle.right && Math.abs(content.y - circle.y) < 8)
  })).toBeTruthy()
  await page.screenshot({ path: 'test-results/test-preview-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({ path: 'test-results/test-preview-mobile.png', fullPage: true })
})

test('teacher reviews a free answer in the review center', async ({ page }) => {
  let version = 1
  let status = 'pending'
  let draft: Record<string, { decision: string; comment: string }> = {}
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/review-center/overview')) return route.fulfill({ json: {
      summary: { employees: 0, assignments: 0, completed: 0, not_started: 0, in_progress: 0,
        pending_review: 0, returned: 0, exempted: 0, overdue: 0 },
      rows: [], total: 0, offset: 0, limit: 30,
    } })
    if (path.endsWith('/admin/reviews') && method === 'GET') return route.fulfill({ json: [{ id: 'review-1', status, learner_name: 'Иван Иванов', campaign_title: 'Вводный курс', test_title: 'Проверка', created_at: '2026-11-25T12:00:00Z' }] })
    if (path.endsWith('/admin/reviews/review-1/claim')) { status = 'claimed'; version++; return route.fulfill({ json: detail() }) }
    if (path.endsWith('/admin/reviews/review-1/draft')) { draft = route.request().postDataJSON().decisions; version++; return route.fulfill({ json: detail() }) }
    if (path.endsWith('/admin/reviews/review-1/complete')) { status = 'completed'; version++; return route.fulfill({ json: detail() }) }
    if (path.endsWith('/admin/reviews/review-1')) return route.fulfill({ json: detail() })
    return route.fulfill({ json: [] })
  })
  function detail() { return { id: 'review-1', status, row_version: version, learner_name: 'Иван Иванов', campaign_title: 'Вводный курс', test_title: 'Проверка', claimed_by: status === 'pending' ? null : 'teacher', draft,
    questions: [
      { id: 'auto-1', kind: 'single', prompt: 'Выберите порядок', image_asset_id: null,
        options: [{ id: 'option-1', text: 'По инструкции', image_asset_id: null }], correct_option_ids: ['option-1'],
        submissions: [{ id: 'submission-0', version: 1, value: { option_ids: ['option-1'] }, is_correct: true, reviews: [] }] },
      { id: 'free-1', kind: 'free_text', prompt: 'Как действовать?', image_asset_id: null, options: [], correct_option_ids: [],
        submissions: [{ id: 'submission-1', version: 1, value: { text: 'По инструкции' }, is_correct: null, reviews: [] }] },
    ] } }
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('row', { name: /Иван Иванов/ }).click()
  await page.getByRole('button', { name: 'Взять в работу' }).click()
  await expect(page.getByText('Выбран · Верный ответ · По инструкции')).toBeVisible()
  await page.getByRole('button', { name: 'Принять' }).click()
  await page.getByRole('button', { name: 'Сохранить решения' }).click()
  await page.getByRole('button', { name: 'Завершить проверку' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('heading', { name: 'Проверка завершена' })).toBeVisible()
})

test('review center separates active material campaigns and employee view without export', async ({ page }) => {
  const summary = { employees: 2, assignments: 3, completed: 1, not_started: 1,
    in_progress: 1, pending_review: 0, returned: 0, exempted: 0, overdue: 1 }
  let dueChanged = false
  await page.route('**/education-next/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [{ id: 17, parent_id: null, title: 'Отдел обучения' }] })
    if (path.endsWith('/admin/reviews')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/review-center/overview')) {
      const employees = url.searchParams.get('group') === 'employees'
      return route.fulfill({ json: { summary, total: employees ? 2 : 1, offset: 0, limit: 30,
        rows: employees ? [
          { employee_id: 'person-1', bitrix_id: 36, first_name: 'Андрей', last_name: 'Абрамов',
            department_ids: [17], assignments: 2, completed: 1, not_started: 0, in_progress: 1,
            pending_review: 0, returned: 0, exempted: 0, overdue: 0, completion_percent: 50 },
          { employee_id: 'person-2', bitrix_id: 73, first_name: 'Иван', last_name: 'Иванов',
            department_ids: [17], assignments: 1, completed: 0, not_started: 1, in_progress: 0,
            pending_review: 0, returned: 0, exempted: 0, overdue: 1, completion_percent: 0 },
        ] : [
          { target_type: 'article_revision', target_id: 'revision-1', target_title: 'Этический кодекс',
            revision_number: 1, revision_date: '2026-11-25', campaign_count: 2,
            assignments: 3, completed: 1, not_started: 1, in_progress: 1, pending_review: 0,
            returned: 0, exempted: 0, overdue: 1, completion_percent: 33,
            campaigns: [
              { campaign_id: 'campaign-1', campaign_title: 'Этический кодекс',
                launched_at: '2026-11-25T10:00:00Z', campaign_due_at: null,
                assignments: 2, completed: 1, not_started: 1, in_progress: 0, pending_review: 0,
                returned: 0, exempted: 0, overdue: 1, completion_percent: 50 },
              { campaign_id: 'campaign-2', campaign_title: 'Повторное ознакомление',
                launched_at: '2026-11-26T10:00:00Z', campaign_due_at: null,
                assignments: 1, completed: 0, not_started: 0, in_progress: 1, pending_review: 0,
                returned: 0, exempted: 0, overdue: 0, completion_percent: 0 },
            ] },
        ] } })
    }
    if (path.endsWith('/admin/assignments/assignment-2/due') && route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON() as { reason: string; confirmed: boolean }
      expect(payload.reason).toBe('Продлить после согласования')
      expect(payload.confirmed).toBe(true)
      dueChanged = true
      return route.fulfill({ json: { id: 'assignment-2', status: 'not_started', due_at: '2026-12-02T10:00:00Z' } })
    }
    if (path.endsWith('/admin/review-center/assignments/assignment-2')) return route.fulfill({ json: {
      id: 'assignment-2', employee_name: 'Иван Иванов', bitrix_id: 73,
      campaign_id: 'campaign-1', campaign_title: 'Этический кодекс', reviewer_names: ['Андрей Абрамов'],
      confirmation_method: null, target_title: 'Этический кодекс', target_type: 'article_revision',
      status: 'not_started', is_overdue: !dueChanged, assigned_at: '2026-11-25T10:00:00Z',
      due_at: dueChanged ? '2026-12-02T10:00:00Z' : '2026-11-26T10:00:00Z', completed_at: null,
      revision_number: 1, revision_date: '2026-11-25', required_total: 0, required_done: 0,
      sections: [], attempts: [], history: dueChanged ? [{ id: 'change-1', action: 'change_due',
        reason: 'Продлить после согласования', occurred_at: '2026-11-26T11:00:00Z', details: {} }] : [],
    } })
    if (path.endsWith('/admin/review-center/assignments')) return route.fulfill({ json: { total: 2, offset: 0, limit: 100, rows: [
      { id: 'assignment-1', campaign_id: 'campaign-1', campaign_title: 'Этический кодекс',
        target_type: 'article_revision', employee_id: 'person-1', employee_name: 'Андрей Абрамов',
        bitrix_id: 36, department_ids: [17], status: 'completed', is_overdue: false,
        assigned_at: '2026-11-25T10:00:00Z', due_at: null, completed_at: '2026-11-26T10:00:00Z', attempts: [] },
      { id: 'assignment-2', campaign_id: 'campaign-1', campaign_title: 'Этический кодекс',
        target_type: 'article_revision', employee_id: 'person-2', employee_name: 'Иван Иванов',
        bitrix_id: 73, department_ids: [17], status: 'not_started', is_overdue: true,
        assigned_at: '2026-11-25T10:00:00Z', due_at: '2026-11-26T10:00:00Z', completed_at: null, attempts: [] },
    ] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('button', { name: 'Проверка отдельных материалов' }).click()
  await page.locator('.review-filters .glass-select-trigger').first().click()
  await expect(page.getByRole('listbox', { name: 'Подразделение' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox', { name: 'Подразделение' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Мои кампании' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'По документам' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Этический кодекс/ })).toBeVisible()
  await page.getByRole('button', { name: 'Открыть кампании: Этический кодекс' }).click()
  await expect(page.locator('.review-campaign-detail tbody tr', { hasText: 'Повторное ознакомление' })).toBeVisible()
  await expect(page.getByText('Отображено 1 из 1')).toBeVisible()
  await expect(page.getByRole('button', { name: /Экспорт|CSV|XLSX/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/review-overview.png', fullPage: true })
  await page.locator('.review-campaign-detail tbody tr', { hasText: 'Запуск: 25.11.2026' }).getByRole('button', { name: 'Открыть' }).click()
  await expect(page.locator('.review-campaign-people table')).toBeVisible()
  const employeeInset = await page.locator('.review-campaign-people-row>td').evaluate(cell => {
    const table = cell.querySelector('.review-campaign-people .table')
    return table ? table.getBoundingClientRect().top - cell.getBoundingClientRect().top : 0
  })
  expect(employeeInset).toBeGreaterThanOrEqual(12)
  await expect(page.getByRole('heading', { name: 'Активные кампании' })).toBeVisible()
  await expect(page.locator('.review-campaign-people tbody tr', { hasText: 'Иван Иванов' })).toContainText('просрочено')
  await page.locator('.review-campaign-people tbody tr', { hasText: 'Иван Иванов' }).getByRole('button', { name: 'Открыть' }).click()
  await expect(page.getByRole('dialog', { name: 'Карточка сотрудника' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Иван Иванов' })).toBeVisible()
  await expect(page.getByText('Этический кодекс · редакция № 1')).toBeVisible()
  await page.getByText('Все действия').click()
  await page.getByRole('button', { name: 'Изменить срок назначения' }).click()
  await page.getByLabel('Новый срок').fill('2026-12-02T13:00')
  await page.getByLabel('Причина').fill('Продлить после согласования')
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByText('Продлить после согласования')).toBeVisible()
  expect(dueChanged).toBe(true)
  await page.getByRole('button', { name: 'Назад к назначениям' }).click()
  await expect(page.locator('.review-campaign-people table')).toBeVisible()
  await page.getByRole('button', { name: 'По сотрудникам' }).click()
  await expect(page.getByRole('row', { name: /Андрей Абрамов/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Иван Иванов/ })).toBeVisible()
})

test('review dashboard shows course rows, campaigns and employee photos', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.route('**/education-next/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (url.pathname.endsWith('/admin/employees/departments') || url.pathname.endsWith('/admin/reviews') || url.pathname.endsWith('/admin/review-center/reviewers')) return route.fulfill({ json: [] })
    if (url.pathname.endsWith('/admin/review-center/overview')) {
      const employees = url.searchParams.get('group') === 'employees'
      const summary = { employees: 1, assignments: 3, completed: 2, not_started: 1, in_progress: 0,
        pending_review: 0, returned: 0, exempted: 0, overdue: 0, required_total: 5, required_done: 4, progress_percent: 80 }
      const rows = employees ? [{ employee_id: 'employee-1', bitrix_id: 36, first_name: 'Андрей', last_name: 'Абрамов',
        department_ids: [], position: 'Руководитель', photo_url: '/avatar.png', assignments: 3, completed: 2,
        not_started: 1, in_progress: 0, pending_review: 0, returned: 0, exempted: 0, overdue: 0,
        completion_percent: 67, progress_percent: 80, required_total: 5, required_done: 4 }] :
        [{ target_type: 'course', target_id: 'course-1', target_title: 'Демо: обучение', campaign_count: 1,
          assignments: 3, completed: 2, not_started: 1, in_progress: 0, pending_review: 0, returned: 0,
          exempted: 0, overdue: 0, completion_percent: 67, progress_percent: 80, required_total: 5, required_done: 4,
          campaigns: [{ campaign_id: 'campaign-1', campaign_title: 'Демо кампания', launched_at: '2026-12-01T10:00:00Z',
            campaign_due_at: '2026-12-18T10:00:00Z', reviewer_names: ['Андрей Абрамов'], assignments: 3,
            completed: 2, not_started: 1, in_progress: 0, pending_review: 0, returned: 0, exempted: 0,
            overdue: 0, completion_percent: 67, progress_percent: 80, required_total: 5, required_done: 4 }] }]
      return route.fulfill({ json: { summary, rows, total: 1, offset: 0, limit: 30 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('button', { name: 'Проверка курсов', exact: true }).click()
  await expect(page.getByRole('row', { name: /Демо: обучение/ })).toBeVisible()
  await expect(page.getByText('Средний прогресс')).toBeVisible()
  await page.getByRole('button', { name: 'Открыть кампании: Демо: обучение' }).click()
  await expect(page.locator('.review-campaign-detail tbody tr', { hasText: 'Демо кампания' })).toBeVisible()
  await page.screenshot({ path: 'test-results/review-courses.png', fullPage: true })
  await page.getByRole('button', { name: 'По сотрудникам' }).click()
  await expect(page.getByRole('row', { name: /Андрей Абрамов/ })).toBeVisible()
  await expect(page.locator('.review-employee-table img')).toHaveAttribute('src', '/avatar.png')
  await page.screenshot({ path: 'test-results/review-employees.png', fullPage: true })
})

test('review center ignores a slower response from an earlier search', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (url.pathname.endsWith('/admin/employees/departments')) return route.fulfill({ json: [] })
    if (url.pathname.endsWith('/admin/reviews')) return route.fulfill({ json: [] })
    if (url.pathname.endsWith('/admin/review-center/overview')) {
      const search = url.searchParams.get('search') || ''
      if (search === 'старый') await new Promise(resolve => setTimeout(resolve, 800))
      return route.fulfill({ json: { summary: { employees: 1, assignments: 1, completed: 0,
        not_started: 1, in_progress: 0, pending_review: 0, returned: 0, exempted: 0,
        overdue: 0, required_total: 0, required_done: 0, progress_percent: 0 },
      total: 1, limit: 30, offset: 0, rows: [{ target_title: search || 'Начальный список',
        target_type: 'article_revision', target_id: 'revision', campaign_count: 1,
        assignments: 1, completed: 0, not_started: 1, in_progress: 0, pending_review: 0,
        returned: 0, exempted: 0, overdue: 0, completion_percent: 0,
        required_total: 0, required_done: 0, progress_percent: 0,
        campaigns: [{ campaign_id: search || 'initial', campaign_title: search || 'Начальный список',
          launched_at: null, campaign_due_at: null, assignments: 1, completed: 0,
          not_started: 1, in_progress: 0, pending_review: 0, returned: 0, exempted: 0,
          overdue: 0, completion_percent: 0, progress_percent: 0 }] }] } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('button', { name: 'Проверка отдельных материалов' }).click()
  const input = page.getByRole('textbox', { name: 'Поиск по документу или сотруднику' })
  await input.fill('старый')
  await page.waitForRequest(request => new URL(request.url()).searchParams.get('search') === 'старый')
  await input.fill('новый')
  await expect(page.getByRole('row', { name: /новый/ })).toBeVisible()
  await page.waitForTimeout(900)
  await expect(page.getByRole('row', { name: /старый/ })).toHaveCount(0)
})

test('review center keeps all employees when moving between large pages', async ({ page }) => {
  const people = Array.from({ length: 35 }, (_, index) => ({
    employee_id: `employee-${index}`, bitrix_id: 1000 + index,
    first_name: `Сотрудник${String(index).padStart(2, '0')}`, last_name: 'Тестовый',
    department_ids: [], assignments: 1, completed: 0, not_started: 1,
    in_progress: 0, pending_review: 0, returned: 0, exempted: 0, overdue: 0,
    completion_percent: 0, progress_percent: 0, required_total: 0, required_done: 0,
  }))
  await page.route('**/education-next/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (url.pathname.endsWith('/admin/employees/departments') || url.pathname.endsWith('/admin/reviews') ||
        url.pathname.endsWith('/admin/review-center/reviewers')) return route.fulfill({ json: [] })
    if (url.pathname.endsWith('/admin/review-center/overview')) {
      const employeeView = url.searchParams.get('group') === 'employees'
      const offset = Number(url.searchParams.get('offset') || 0)
      return route.fulfill({ json: { context: 'materials', group: employeeView ? 'employees' : 'targets',
        summary: { employees: 35, assignments: 35, completed: 0, not_started: 35,
          in_progress: 0, pending_review: 0, returned: 0, exempted: 0, overdue: 0,
          required_total: 0, required_done: 0, progress_percent: 0 },
        rows: employeeView ? people.slice(offset, offset + 30) : [],
        total: employeeView ? 35 : 0, offset, limit: 30 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('button', { name: 'Проверка отдельных материалов' }).click()
  await page.getByRole('button', { name: 'По сотрудникам' }).click()
  await expect(page.getByRole('row', { name: /Сотрудник00/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Сотрудник30/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Далее' }).click()
  await expect(page.getByRole('row', { name: /Сотрудник30/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Сотрудник00/ })).toHaveCount(0)
  await expect(page.getByText('31–35 из 35')).toBeVisible()
  await page.getByRole('button', { name: 'Назад', exact: true }).click()
  await expect(page.getByRole('row', { name: /Сотрудник00/ })).toBeVisible()
})

test('editor reorders course sections by dragging the section heading', async ({ page }) => {
  const course = { id: 'course-1', title: 'Курс', description: '', mode: 'free', status: 'draft', row_version: 2,
    updated_at: '2026-11-25T12:00:00Z', sections: [
      { id: 'first', title: 'Первый', position: 0, items: [] },
      { id: 'second', title: 'Второй', position: 1, items: [] },
    ] }
  let ordered: Record<string, unknown> | undefined
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1/program/order')) {
      ordered = route.request().postDataJSON()
      return route.fulfill({ json: { row_version: 3 } })
    }
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row').filter({ has: page.getByRole('cell', { name: /^Курс(?: Черновик)?$/ }) }).click()
  await page.locator('.course-editor-main>.heading .course-menu summary').click()
  await page.getByRole('button', { name: 'Последовательный' }).click()
  await page.locator('.course-editor-main>.heading .course-menu summary').click()
  await expect(page.getByRole('button', { name: 'Последовательный' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.course-title-pill')).toHaveCSS('border-radius', '22px')
  await page.getByRole('button', { name: 'Изменить название курса' }).click()
  await page.getByRole('textbox', { name: 'Название курса' }).fill('Новый курс')
  await expect(page.getByRole('textbox', { name: 'Название курса' })).toHaveValue('Новый курс')
  await expect(page.getByRole('heading', { name: 'Переименовать раздел' })).toHaveCount(0)
  await page.getByRole('heading', { name: '2. Второй' }).dragTo(page.locator('.course-section').first())
  await expect.poll(() => (ordered?.sections as { id: string }[] | undefined)?.[0]?.id).toBe('second')
  await expect(page.getByRole('heading', { name: '1. Второй' })).toBeVisible()
})

test('editor switches course material requirement from its label', async ({ page }) => {
  const course = { id: 'course-1', title: 'Курс', description: '', mode: 'free', status: 'draft', row_version: 2,
    updated_at: '2026-12-14T12:00:00Z', sections: [{ id: 'section-1', title: 'Материалы', position: 0,
      items: [{ id: 'item-1', kind: 'article', article_id: 'article-1', test_id: null, title: 'Правила', position: 0, required: false }] }] }
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'editor', name: 'Редактор', role: 'editor' } })
    if (path.endsWith('/admin/courses')) return route.fulfill({ json: [course] })
    if (path.endsWith('/admin/courses/course-1/items/item-1/requirement')) {
      expect(route.request().postDataJSON()).toEqual({ required: true, row_version: 2 })
      return route.fulfill({ json: { id: 'item-1', required: true, row_version: 3 } })
    }
    if (path.endsWith('/admin/courses/course-1')) return route.fulfill({ json: course })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('row').filter({ has: page.getByRole('cell', { name: /^Курс(?: Черновик)?$/ }) }).click()
  await expect(page.getByRole('button', { name: 'Поднять раздел Материалы' })).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Как редактировать курс' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Необязательно: Правила. Переключить' }).click()
  await expect(page.getByRole('button', { name: 'Обязательно: Правила. Переключить' })).toBeVisible()
  await page.locator('.course-item-menu summary[aria-label="Действия: Правила"]').click()
  await expect(page.getByRole('button', { name: 'Сделать необязательным' })).toHaveCount(0)
})
