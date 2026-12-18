import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('admin sees only learner navigation on a phone', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('navigation', { name: 'Разделы' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Админка' })).toBeHidden()
  await expect(page.locator('header')).toHaveCSS('border-bottom-right-radius', '0px')
  await expect(page.locator('.learner-main')).toHaveCSS('border-top-left-radius', '0px')
  const tapColor = await page.getByRole('button', { name: 'Обучение' }).evaluate(node => getComputedStyle(node).getPropertyValue('-webkit-tap-highlight-color'))
  expect(tapColor).toBe('rgba(0, 0, 0, 0)')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const transition = await page.getByRole('button', { name: 'Обучение' }).evaluate(node => getComputedStyle(node).transitionDuration)
  expect(Number.parseFloat(transition)).toBeLessThan(0.01)
})

test('pulling the assignment list refreshes it without changing the selected tab', async ({ page }) => {
  let reads = 0
  let showUpdated = false
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) {
      reads++
      return route.fulfill({ json: [{ id: 'course-1', title: showUpdated ? 'Обновлённый курс' : 'Первый курс', target_type: 'course', status: 'in_progress', due_at: null, is_overdue: false }] })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: /Первый курс/ })).toBeVisible()
  const readsBeforePull = reads
  showUpdated = true
  await page.locator('.learning-pull-region').evaluate(region => {
    const start = new Touch({ identifier: 1, target: region, clientX: 120, clientY: 100 })
    const end = new Touch({ identifier: 1, target: region, clientX: 120, clientY: 230 })
    region.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [start] }))
    region.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [end] }))
  })
  await expect(page.getByText('Отпустите, чтобы обновить')).toBeVisible()
  await page.locator('.learning-pull-region').evaluate(region => region.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] })))
  await expect(page.getByRole('button', { name: /Обновлённый курс/ })).toBeVisible()
  expect(reads).toBeGreaterThan(readsBeforePull)
  await expect(page.locator('.tabs button.active')).toHaveText('Курсы')
})

test('mobile learner sees full assignment titles, status, due date and profile', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'long-course', title: 'Длинное название курса с документами, тестами и практическими заданиями', target_type: 'course', status: 'in_progress', due_at: '2026-12-25T12:00:00Z', is_overdue: false }] })
    if (path.endsWith('/my/profile')) return route.fulfill({ json: { name: 'Андрей Абрамов', position: 'Руководитель отдела', photo_url: null, points: 30, completed_assignments: 4, active_assignments: 2, rewards: [{ id: 'reward-1', test_title: 'Проверка знаний после изучения документа', points: 10, awarded_at: '2026-12-16T12:00:00Z' }] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const card = page.getByRole('button', { name: /Длинное название курса/ })
  await expect(card).toContainText('практическими заданиями')
  await expect(card).toContainText('В процессе')
  await expect(card).toContainText('25.12.2026')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/mobile-assignment-card.png' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).tap()
  await expect(page.getByRole('heading', { name: 'Андрей Абрамов' })).toBeVisible()
  await expect(page.getByText('Руководитель отдела')).toBeVisible()
  await expect(page.getByText('Завершено назначений')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/mobile-profile.png' })
  await page.setViewportSize({ width: 1800, height: 800 })
  await expect(page.getByRole('heading', { name: 'Последние награды' })).toBeVisible()
  expect((await page.locator('.profile-page').boundingBox())?.width).toBeGreaterThan(1120)
  await page.screenshot({ path: 'test-results/desktop-profile.png' })
})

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
  await page.getByRole('button', { name: /Вводный курс/ }).tap()
  await expect(page.getByRole('heading', { name: 'Вводный курс' })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 740 })
  await page.screenshot({ path: 'test-results/mobile-course-detail-320.png' })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Начать обучение' }).tap()
  await page.getByRole('button', { name: /Правила/ }).tap()
  await expect(page.getByText('Текст правил')).toBeVisible()
  await expect(page.locator('.learner-main .article-page .article-editor')).toHaveCSS('border-top-width', '0px')
  await page.screenshot({ path: 'test-results/mobile-article-reader.png', fullPage: true })
  await page.getByRole('button', { name: 'Ознакомился' }).tap()
  await expect(page.locator('.learning-revision-state .learning-status')).toHaveText('Завершено')
  await expect(page.locator('.learning-progress-pill')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: 'test-results/mobile-learner-complete.png', fullPage: true })
})

test('assigned revision stays hidden until learning starts', async ({ page }) => {
  let status = 'not_started'
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [{ id: 'revision-assignment', title: 'Новое ознакомление', target_type: 'article_revision', status, due_at: null }] })
    if (path.endsWith('/my/assignments/revision-assignment') && route.request().method() === 'GET') return route.fulfill({ json: {
      id: 'revision-assignment', title: 'Новое ознакомление', target_type: 'article_revision', status, due_at: null,
      revision: { id: 'revision-1', article_title: 'Инструкция', number: 1, description: 'Описание изменений', acknowledged: false,
        body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Содержимое инструкции' }] }] } },
    } })
    if (path.endsWith('/my/assignments/revision-assignment/start')) { status = 'in_progress'; return route.fulfill({ json: { status } }) }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Обновления' }).tap()
  await page.getByRole('button', { name: /Новое ознакомление/ }).tap()
  await expect(page.getByText('Содержимое инструкции')).toHaveCount(0)
  await expect(page.getByText('Описание изменений')).toHaveCount(0)
  await page.getByRole('button', { name: 'Начать обучение' }).tap()
  await expect(page.getByText('Содержимое инструкции')).toBeVisible()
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
  expect((await page.locator('.google-embed').boundingBox())?.width).toBeLessThanOrEqual(380)
  await page.screenshot({ path: 'test-results/mobile-google-article.png', fullPage: true })
  const scrollable = await page.locator('.google-embed').evaluate(element => {
    const nodes = [element, ...element.querySelectorAll('*')]
    return nodes.some(node => node.scrollHeight > node.clientHeight + 20 && getComputedStyle(node).overflowY !== 'visible')
  })
  expect(scrollable).toBeTruthy()
})

test('Google document error retries and its table has rounded corners', async ({ page }) => {
  let requests = 0
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Документы', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Таблица', summary: '', row_version: 1,
        body: { type: 'doc', content: [{ type: 'google_document', attrs: { fileId: 'doc12345678' } }] } }],
    } })
    if (path.endsWith('/google/articles/article-1/documents/doc12345678')) {
      requests += 1
      return requests <= 2 ? route.fulfill({ status: 503, body: '' }) : route.fulfill({ json: {
        title: 'Таблица', revision_id: 'r1', fetched_at: '2026-12-18T10:00:00Z',
        blocks: [{ type: 'table', rows: [['Раздел', 'Описание'], ['Курс', 'Обучение']] }],
      } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).tap()
  await page.getByRole('button', { name: 'Папка Документы' }).tap()
  await page.getByRole('button', { name: 'Статья Таблица' }).tap()
  await expect(page.getByText('Документ пока не загрузился')).toBeVisible()
  await page.getByRole('button', { name: 'Загрузить снова' }).tap()
  await expect(page.locator('.google-document-text table')).toBeVisible()
  await expect(page.locator('.google-document-text table')).toHaveCSS('border-radius', '12px')
  expect(requests).toBeGreaterThanOrEqual(3)
})

test('article media has styled audio and video viewing actions', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => false }) })
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Материалы', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Медиа', summary: '', row_version: 1,
        body: { type: 'doc', content: [
          { type: 'mediaEmbed', attrs: { assetId: 'audio-1' } },
          { type: 'mediaEmbed', attrs: { assetId: 'video-1' } },
        ] } }],
    } })
    if (path.endsWith('/media/audio-1/info')) return route.fulfill({ json: { id: 'audio-1', kind: 'audio', source_type: 'upload', title: 'Аудио', file_url: '/audio.mp3', embed_url: null } })
    if (path.endsWith('/media/video-1/info')) return route.fulfill({ json: { id: 'video-1', kind: 'video', source_type: 'rutube', title: 'Видео', file_url: null, embed_url: 'https://rutube.ru/play/embed/123456/' } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).tap()
  await page.getByRole('button', { name: 'Папка Материалы' }).tap()
  await page.getByRole('button', { name: 'Статья Медиа' }).tap()
  await expect(page.locator('.media-audio-player')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Воспроизвести' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Во весь экран' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Повернуть' })).toBeVisible()
  await page.getByRole('button', { name: 'Во весь экран' }).tap()
  await expect(page.locator('.media-video-expanded')).toBeVisible()
  expect((await page.locator('.media-video-expanded').boundingBox())?.width).toBeGreaterThanOrEqual(380)
  await page.locator('.media-video-fullscreen-actions').getByRole('button', { name: 'Повернуть' }).tap()
  await expect(page.locator('.media-video-rotated')).toBeVisible()
  await expect(page.locator('.media-video-rotated iframe')).not.toHaveCSS('transform', 'none')
  await page.screenshot({ path: 'test-results/mobile-video-expanded.png' })
  await page.locator('.media-video-fullscreen-actions').getByRole('button', { name: 'Свернуть' }).tap()
  await expect(page.locator('.media-video-expanded')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/mobile-article-media.png', fullPage: true })
})

test('article image opens in a reader and table text does not select on touch', async ({ page }) => {
  const imageId = '11111111-1111-4111-8111-111111111111'
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Документы', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Инструкция', summary: 'Краткое описание', row_version: 1,
        body: { type: 'doc', content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Как работать' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Откройте раздел и прочитайте материал.' }] },
          { type: 'articleImage', attrs: { assetId: imageId, alt: 'Пример экрана' } },
          { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Раздел' }] }] }, { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Описание' }] }] }] }] },
        ] } }],
    } })
    if (path.endsWith(`/media/${imageId}`)) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#d9b795"/></svg>' })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).tap()
  await page.getByRole('button', { name: 'Папка Документы' }).tap()
  await page.getByRole('button', { name: 'Статья Инструкция' }).tap()
  await expect(page.locator('.article-editor .tiptap h2')).toHaveCSS('font-size', '21px')
  await expect(page.locator('.article-editor table')).toHaveCSS('user-select', 'none')
  expect((await page.locator('img[data-type="article-image"]').boundingBox())?.width).toBeGreaterThan(300)
  await page.locator('img[data-type="article-image"]').tap()
  await expect(page.getByRole('dialog', { name: 'Просмотр изображения' })).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть изображение' }).tap()
  await expect(page.getByRole('dialog', { name: 'Просмотр изображения' })).toHaveCount(0)
})

test('desktop learner fills the available width at larger scale', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Ученик', role: 'employee' } })
    if (path.endsWith('/my/profile')) return route.fulfill({ json: { name: 'Ученик', total_points: 0, completed_assignments: 0, active_assignments: 0, rewards: [] } })
    return route.fulfill({ json: [] })
  })
  for (const width of [1280, 1800]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('navigation', { name: 'Разделы' })).toBeVisible()
    const bounds = await page.locator('#root').boundingBox()
    expect(bounds?.width).toBeGreaterThanOrEqual(width - 2)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  }
})
