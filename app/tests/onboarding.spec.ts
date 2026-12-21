import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Это учебный материал.' }] }] }

test('employee opens the course and article personally during phone onboarding', async ({ page }) => {
  let status = 'not_started'
  let acknowledged = false
  const revisions = { one: { status: 'not_started', acknowledged: false }, two: { status: 'not_started', acknowledged: false } }
  const mutations: string[] = []
  await page.route('**/education-next/api/**', route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    if (method !== 'GET') mutations.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'employee-1', name: 'Тестовый сотрудник', role: 'employee' } })
    if (path.endsWith('/my/onboarding/restart')) { status = 'not_started'; acknowledged = false; revisions.one = { status: 'not_started', acknowledged: false }; revisions.two = { status: 'not_started', acknowledged: false }; return route.fulfill({ json: { ready: true } }) }
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: url.searchParams.has('include_onboarding') ? [{ id: 'demo', title: 'Курс: как пользоваться РТМ Обучением', target_type: 'course', status, due_at: null, is_overdue: false }, { id: 'revision-one', title: 'Обновление 1: подтверждение чтения', target_type: 'article_revision', status: revisions.one.status, due_at: null, is_overdue: false }, { id: 'revision-two', title: 'Обновление 2: короткий тест', target_type: 'article_revision', status: revisions.two.status, due_at: null, is_overdue: false }] : [] })
    if (path.endsWith('/my/assignments/demo/start')) { status = 'in_progress'; return route.fulfill({ json: { status } }) }
    if (path.endsWith('/my/assignments/demo/items/article/acknowledge')) { acknowledged = true; return route.fulfill({ json: { acknowledged: true } }) }
    if (path.endsWith('/my/assignments/demo/items/test/attempts') || path.endsWith('/my/assignments/revision-two/revision/attempts')) return route.fulfill({ json: { id: path.includes('/demo/') ? 'course-attempt' : 'revision-attempt', attempt_no: 1, status: 'in_progress', deadline_at: null, correction_deadline_at: null, questions: [{ id: 'question', kind: 'single', prompt: 'Где открыть обучение?', required: true, image_asset_id: null, options: [{ id: 'option', text: 'В разделе «Обучение»', image_asset_id: null }], answer: null, correction_required: false, review_comment: null }] } })
    if (path.endsWith('/submit')) return route.fulfill({ json: { status: 'passed', correct_count: 1, auto_count: 1 } })
    for (const [key, id] of [['one', 'revision-one'], ['two', 'revision-two']] as const) {
      if (path.endsWith(`/my/assignments/${id}/start`)) { revisions[key].status = 'in_progress'; return route.fulfill({ json: { status: 'in_progress' } }) }
      if (path.endsWith(`/my/assignments/${id}/revision/acknowledge`)) { revisions[key].acknowledged = true; if (key === 'one') revisions[key].status = 'completed'; return route.fulfill({ json: { acknowledged: true } }) }
      if (path.endsWith(`/my/assignments/${id}`)) return route.fulfill({ json: { id, title: key === 'one' ? 'Обновление 1: подтверждение чтения' : 'Обновление 2: короткий тест', target_type: 'article_revision', status: revisions[key].status, due_at: null, revision: { id: key, article_title: 'Рабочая статья', number: key === 'one' ? 1 : 2, date: '2026-12-21', description: 'Теперь здесь показаны изменения.', body, acknowledged: revisions[key].acknowledged, test_id: key === 'two' ? 'revision-test' : null } } })
    }
    if (path.endsWith('/my/assignments/demo')) return route.fulfill({ json: { id: 'demo', title: 'Курс: как пользоваться РТМ Обучением', target_type: 'course', status, due_at: null, required_total: 2, required_done: acknowledged ? 1 : 0, progress_total: 2, progress_done: acknowledged ? 1 : 0,
      course: { title: 'Как пользоваться РТМ Обучением', description: '', mode: 'sequential', sections: [{ id: 'section', title: 'Начало работы', items: [
        { id: 'article', kind: 'article', title: 'Как пользоваться приложением', required: true, completed: acknowledged, locked: false, test_id: null, article: { id: 'article', summary: '', body } },
        { id: 'test', kind: 'test', title: 'Проверка', required: true, completed: false, locked: !acknowledged, test_id: 'test', article: null },
      ] }] } } })
    if (path.endsWith('/my/profile')) return route.fulfill({ json: { name: 'Тестовый сотрудник', position: '', points: 0, completed_assignments: 0, active_assignments: 0, rewards: [] } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: { folders: [], articles: [], has_more: false } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await expect(page.getByText('Курс: как пользоваться РТМ Обучением')).toHaveCount(0)
  await page.getByRole('button', { name: 'Как пользоваться приложением' }).click()
  await expect(page.getByRole('heading', { name: 'Добро пожаловать!' })).toBeVisible()
  expect(mutations).toEqual(['/education-next/api/my/onboarding/restart'])
  await page.getByRole('button', { name: 'Далее' }).click()
  await expect(page.getByRole('heading', { name: 'Ваше обучение' })).toBeVisible()
  await page.waitForTimeout(700)
  await expect(page.getByRole('heading', { name: 'Ваше обучение' })).toBeVisible()
  await page.locator('[data-onboarding="course-row"]').click()
  await expect(page.getByRole('heading', { name: 'Откройте курс' })).toBeVisible()
  await page.locator('[data-onboarding="start-assignment"]').click()
  await expect(page.getByRole('heading', { name: 'Прочитайте статью' })).toBeVisible()
  await page.locator('[data-onboarding="course-article-item"]').click()
  await expect(page.getByRole('heading', { name: 'Посмотрите материал' })).toBeVisible()
  await page.screenshot({ path: 'test-results/onboarding-article-practice.png' })
  await page.getByRole('button', { name: 'Далее' }).click()
  await expect(page.getByRole('heading', { name: 'Подтвердите чтение' })).toBeVisible()
  await page.locator('[data-onboarding="acknowledge-course"]').click()
  await expect(page.getByRole('heading', { name: 'Перейдите к проверке' })).toBeVisible()
  expect(mutations).toContain('/education-next/api/my/assignments/demo/items/article/acknowledge')
  await page.locator('[data-onboarding="course-test-item"]').click()
  await expect(page.getByRole('heading', { name: 'Начните тест' })).toBeVisible()
  await page.locator('[data-onboarding="start-test"]').click()
  await expect(page.getByRole('heading', { name: 'Ответьте сами' })).toBeVisible()
  await page.locator('.test-attempt-option').click()
  await page.getByRole('button', { name: 'Отправить ответы' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('button', { name: 'Продолжить' })).toBeEnabled()
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'К программе' }).click()
  await expect(page.getByRole('heading', { name: 'Вернитесь к обучению' })).toBeVisible()
  await page.getByRole('button', { name: 'К обучению' }).click()
  await expect(page.getByRole('heading', { name: 'Что такое обновления' })).toBeVisible()
  await page.getByRole('button', { name: 'Обновления' }).click()
  await expect(page.getByRole('heading', { name: 'Первое изменение' })).toBeVisible()
  await page.locator('[data-onboarding="revision-one-row"]').click()
  await expect(page.getByRole('heading', { name: 'Начните ознакомление' })).toBeVisible()
  await page.locator('[data-onboarding="start-assignment"]').click()
  await expect(page.getByRole('heading', { name: 'Что поменялось' })).toBeVisible()
  await page.getByRole('button', { name: 'Далее' }).click()
  await page.locator('[data-onboarding="acknowledge-revision"]').click()
  await expect(page.getByRole('heading', { name: 'Вернитесь к списку' })).toBeVisible()
  await page.getByRole('button', { name: 'К обучению' }).click()
  await expect(page.getByRole('heading', { name: 'Следующее изменение' })).toBeVisible()
  await page.locator('[data-onboarding="revision-two-row"]').click()
  await expect(page.getByRole('heading', { name: 'Откройте редакцию' })).toBeVisible()
  await page.locator('[data-onboarding="start-assignment"]').click()
  await expect(page.getByRole('heading', { name: 'Посмотрите изменения' })).toBeVisible()
  await page.getByRole('button', { name: 'Далее' }).click()
  await page.locator('[data-onboarding="acknowledge-revision"]').click()
  await expect(page.getByRole('heading', { name: 'Начните проверку' })).toBeVisible()
  await page.locator('[data-onboarding="start-test"]').click()
  await expect(page.getByRole('heading', { name: 'Ответьте на вопрос' })).toBeVisible()
  await page.locator('.test-attempt-option').click()
  await page.getByRole('button', { name: 'Отправить ответы' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.getByRole('button', { name: 'Продолжить' })).toBeEnabled()
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'К обучению' }).click()
  await expect(page.getByRole('heading', { name: 'База знаний' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.getByRole('heading', { name: 'Найдите материал' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await expect(page.getByRole('heading', { name: 'Ваши результаты' })).toBeVisible()
  await page.getByRole('button', { name: 'Готово' }).click()
  await expect(page.getByRole('region', { name: 'Подсказка по приложению' })).toHaveCount(0)
  await expect(page.getByText('Курс: как пользоваться РТМ Обучением')).toHaveCount(0)
})

test('desktop entry explains phone availability', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ json: path.endsWith('/auth/me') ? { id: 'employee-1', name: 'Тестовый сотрудник', role: 'employee' } : path.endsWith('/my/profile') ? { name: 'Тестовый сотрудник', position: '', points: 0, completed_assignments: 0, active_assignments: 0, rewards: [] } : [] })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await page.getByRole('button', { name: /Как пользоваться приложением/ }).click()
  await expect(page.getByText('Пошаговое знакомство доступно на телефоне.')).toBeVisible()
})
