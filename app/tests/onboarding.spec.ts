import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const demoRows = [
  { id: 'course-demo', title: 'Курс: как пользоваться РТМ Обучением', target_type: 'course', status: 'completed', due_at: null, is_overdue: false },
  { id: 'revision-one', title: 'Обновление 1: подтверждение чтения', target_type: 'article_revision', status: 'completed', due_at: null, is_overdue: false },
  { id: 'revision-two', title: 'Обновление 2: короткий тест', target_type: 'article_revision', status: 'completed', due_at: null, is_overdue: false },
]
const article = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Учебная статья о разделах приложения.' }] }] }

async function mockApp(page: import('@playwright/test').Page) {
  const mutations: string[] = []
  await page.route('**/education-next/api/**', route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (route.request().method() !== 'GET') mutations.push(path)
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'onboarding-learner', name: 'Андрей Абрамов', role: 'employee' } })
    if (path.endsWith('/my/assignments')) return route.fulfill({ json: url.searchParams.has('include_onboarding') ? demoRows : [] })
    if (path.endsWith('/my/assignments/course-demo')) return route.fulfill({ json: { id: 'course-demo', title: demoRows[0].title, target_type: 'course', status: 'completed', due_at: null, required_total: 2, required_done: 2, progress_total: 2, progress_done: 2,
      course: { title: 'Как пользоваться РТМ Обучением', description: '', mode: 'sequential', sections: [{ id: 'section', title: 'Начало работы', items: [
        { id: 'article', kind: 'article', title: 'Три раздела приложения', required: true, completed: true, locked: false, test_id: null, article: { id: 'article', summary: '', body: article } },
        { id: 'test', kind: 'test', title: 'Три простых вопроса', required: true, completed: true, locked: false, test_id: 'test', article: null },
      ] }] } } })
    if (path.endsWith('/my/assignments/revision-one') || path.endsWith('/my/assignments/revision-two')) {
      const second = path.endsWith('revision-two')
      return route.fulfill({ json: { id: second ? 'revision-two' : 'revision-one', title: demoRows[second ? 2 : 1].title, target_type: 'article_revision', status: 'completed', due_at: null,
        revision: { id: second ? 'rev2' : 'rev1', article_title: 'Как работать с обновлениями документов', number: second ? 2 : 1, date: '2026-12-21',
          description: second ? 'Что изменилось: добавлен короткий тест.' : 'Что изменилось: добавлен поиск материалов.', body: article, acknowledged: true, test_id: second ? 'test-rev' : null } } })
    }
    if (path.endsWith('/my/profile')) return route.fulfill({ json: { name: 'Андрей Абрамов', position: 'Руководитель отдела', points: 0, completed_assignments: 0, active_assignments: 0, rewards: [] } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Рабочие документы', description: '', workflow_status: 'active' }], articles: [], has_more: false } })
    return route.fulfill({ json: [] })
  })
  return mutations
}

test('phone tour follows real sections and preserves course progress', async ({ page }) => {
  const mutations = await mockApp(page)
  await page.goto('/')
  await expect(page.getByRole('dialog', { name: 'Знакомство с приложением' })).toHaveCount(0)
  await expect(page.getByText('Курс: как пользоваться РТМ Обучением')).toHaveCount(0)
  await page.getByRole('button', { name: 'Пройти онбординг' }).click()
  await expect(page.getByRole('heading', { name: 'Давайте знакомиться' })).toBeVisible()
  const stages: [string, string | null][] = [
    ['Обучение', 'header nav[aria-label="Разделы"] button:nth-child(1)'], ['Курсы', '.learner-main .tabs button:nth-child(1)'],
    ['Учебный курс', '[data-onboarding="course-row"]'], ['Программа курса', '[data-onboarding="course-detail"]'],
    ['Статья', '[data-onboarding="course-article"] .article-page h1'], ['Тест курса', '[data-onboarding="course-test"]'],
    ['Обновления', '.learner-main .tabs button:nth-child(2)'], ['Первое обновление', '[data-onboarding="revision-one-row"]'],
    ['Что изменилось', '[data-onboarding="revision-one"] .learning-revision-description'],
    ['Второе обновление', '[data-onboarding="revision-two-row"]'],
    ['Подтверждение тестом', '[data-onboarding="revision-two"] .learning-revision-description'],
    ['База знаний', 'header nav[aria-label="Разделы"] button:nth-child(2)'], ['Поиск материалов', '.knowledge-search'],
    ['Профиль', 'header nav[aria-label="Разделы"] button:nth-child(3)'], ['Ваши результаты', '.profile-metrics'], ['Готово!', null],
  ]
  for (const [heading, target] of stages) {
    await page.getByRole('dialog', { name: 'Знакомство с приложением' }).getByRole('button', { name: 'Далее' }).click()
    await expect(page.getByRole('dialog', { name: 'Знакомство с приложением' }).getByRole('heading', { name: heading })).toBeVisible()
    if (target) await expect(page.locator(target)).toBeVisible()
    if (target) await expect(page.locator('.onboarding-spotlight')).toBeVisible()
    if (heading === 'Статья' || heading === 'Поиск материалов') await page.screenshot({ path: `test-results/tour-${heading === 'Статья' ? 'article' : 'knowledge'}.png` })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  }
  expect(mutations).toEqual([])
  await page.getByRole('button', { name: 'Завершить' }).click()
  await expect(page.getByRole('dialog', { name: 'Знакомство с приложением' })).toHaveCount(0)
  await expect(page.getByText('Курс: как пользоваться РТМ Обучением')).toHaveCount(0)
  await page.getByRole('button', { name: 'Пройти онбординг' }).click()
  await expect(page.getByRole('heading', { name: 'Давайте знакомиться' })).toBeVisible()
})

test('desktop onboarding entry shows phone availability', async ({ page }) => {
  await mockApp(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'Профиль' }).click()
  await page.getByRole('button', { name: /Как пользоваться приложением/ }).click()
  await expect(page.getByText('Пошаговый показ доступен на телефоне.')).toBeVisible()
})
