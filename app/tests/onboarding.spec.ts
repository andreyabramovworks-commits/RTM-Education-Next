import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

async function mockApp(page: import('@playwright/test').Page) {
  await page.route('**/education-next/api/**', route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'onboarding-learner', name: 'Андрей Абрамов', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: [
      { id: 'course-1', title: 'Как пользоваться РТМ Обучением', target_type: 'course', status: 'not_started', due_at: null, is_overdue: false },
      { id: 'update-1', title: 'Обновление: поиск материалов', target_type: 'article_revision', status: 'not_started', due_at: null, is_overdue: false },
    ] })
    if (path.endsWith('/my/profile')) return route.fulfill({ json: { name: 'Андрей Абрамов', position: 'Руководитель отдела', points: 0,
      completed_assignments: 0, active_assignments: 2, rewards: [] } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: { folders: [
      'Общие документы компании', 'Управление', 'Персонал', 'Маркетинг и продажи',
      'Финансы', 'Производство', 'Проверка RTM Education Next',
    ].map((title, index) => ({ id: `folder-${index}`, parent_id: null, title, description: '', workflow_status: 'active' })), articles: [], has_more: false } })
    return route.fulfill({ json: [] })
  })
}

test('phone onboarding explains the real sections and can be reopened from profile', async ({ page }) => {
  await mockApp(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Добро пожаловать в РТМ Обучение' })).toBeVisible()
  await page.screenshot({ path: 'test-results/onboarding-welcome.png' })
  for (const heading of ['Три раздела', 'Курсы и обновления', 'База знаний', 'Ваши результаты']) {
    await page.getByRole('button', { name: 'Далее' }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    if (heading === 'База знаний') { await expect(page.locator('.onboarding-spotlight')).toBeVisible(); await page.screenshot({ path: 'test-results/onboarding-step-knowledge.png' }) }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  }
  await page.getByRole('button', { name: 'Начать работу' }).click()
  await expect(page.getByRole('dialog', { name: 'Знакомство с приложением' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Обучение' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await expect(page.getByRole('heading', { name: 'Профиль' })).toBeVisible()
  await page.getByRole('button', { name: /Как пользоваться приложением/ }).click()
  await expect(page.getByRole('heading', { name: 'Добро пожаловать в РТМ Обучение' })).toBeVisible()
  await page.getByRole('button', { name: 'Пропустить' }).click()
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Знакомство с приложением' })).toHaveCount(0)
})

test('desktop entry explains phone availability', async ({ page }) => {
  await mockApp(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await page.getByRole('button', { name: /Как пользоваться приложением/ }).click()
  await expect(page.getByText('Пошаговый показ доступен на телефоне.')).toBeVisible()
})

test('phone learner screens fit and provide article illustrations', async ({ page }) => {
  await mockApp(page)
  await page.addInitScript(() => localStorage.setItem('rtm-onboarding-v1:onboarding-learner', 'done'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Обучение' })).toBeVisible()
  await page.screenshot({ path: 'test-results/onboarding-learning.png' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.getByRole('heading', { name: 'База знаний' })).toBeVisible()
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'test-results/onboarding-knowledge.png' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await expect(page.getByRole('heading', { name: 'Профиль' })).toBeVisible()
  await page.waitForTimeout(350)
  await page.screenshot({ path: 'test-results/onboarding-profile.png' })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
})
