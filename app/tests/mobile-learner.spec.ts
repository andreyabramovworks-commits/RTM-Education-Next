import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('learner completes an assigned article by touch without horizontal overflow', async ({ page }) => {
  let status = 'not_started'
  let completed = false
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'assignment-1', title: 'Вводный курс', target_type: 'course', status, due_at: null, is_overdue: false }] })
    if (path.endsWith('/my/assignments/assignment-1') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'assignment-1', title: 'Вводный курс', target_type: 'course', status, due_at: null,
      required_total: 1, required_done: Number(completed),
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
  await expect(page.getByRole('button', { name: 'Админка' })).toHaveCount(0)
  await page.getByRole('row', { name: /Вводный курс/ }).tap()
  await expect(page.getByRole('heading', { name: 'Вводный курс' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Начать обучение' }).tap()
  await page.getByRole('button', { name: /Статья Правила/ }).tap()
  await expect(page.getByText('Текст правил')).toBeVisible()
  await page.getByRole('button', { name: 'Ознакомился' }).tap()
  await expect(page.getByText('Обязательных материалов: 1 из 1')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/mobile-learner-complete.png', fullPage: true })
})

test('learner opens a knowledge article and scrolls a Google document by touch', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Инструкция', summary: '', row_version: 1,
        body: { type: 'doc', content: [{ type: 'google_document', attrs: { fileId: 'doc12345678' } }] } }],
    } })
    if (path.endsWith('/google/articles/article-1/documents/doc12345678')) return route.fulfill({ json: {
      title: 'Инструкция', revision_id: 'r1', fetched_at: '2026-12-14T10:00:00Z',
      blocks: Array.from({ length: 35 }, (_, index) => ({ type: 'paragraph', style: 'NORMAL_TEXT', text: `Строка ${index + 1}` })),
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).tap()
  await page.getByRole('button', { name: 'Папка Регламенты' }).tap()
  await page.getByRole('button', { name: 'Статья Инструкция' }).tap()
  await expect(page.locator('.google-embed')).toContainText('Строка 35')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  const scrollable = await page.locator('.google-embed').evaluate(element => {
    const nodes = [element, ...element.querySelectorAll('*')]
    return nodes.some(node => node.scrollHeight > node.clientHeight + 20 && getComputedStyle(node).overflowY !== 'visible')
  })
  expect(scrollable).toBeTruthy()
})
