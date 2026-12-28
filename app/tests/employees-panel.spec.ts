import { expect, test } from '@playwright/test'

for (const viewport of [{ width: 1440, height: 900 }, { width: 900, height: 900 }]) {
  test(`employee panel and cards fit ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.route('**/education-next/api/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin', onboarding_seen: true } })
      if (path.endsWith('/admin/courses')) return route.fulfill({ json: [] })
      if (path.endsWith('/admin/employees/insights')) return route.fulfill({ json: {
        employees: [{ id: 'one', bitrix_id: 36, name: 'Андрей Абрамов', position: 'Руководитель отдела контроля качества', photo_url: null, departments: ['Контроль качества'], head_departments: ['Контроль качества'], local_role: 'developer', effective_role: 'developer', active: true, score: 120, in_learning: 1, last_at: '2026-12-25T10:00:00Z' }],
        departments: [{ id: 1, title: 'Контроль качества', parent_id: null, head_bitrix_id: 36 }, { id: 2, title: 'Группа проверки', parent_id: 1, head_bitrix_id: null }], totals: { employees: 1, heads: 1, learning: 1, points: 120 } } })
      if (path.endsWith('/admin/employees/one/insights')) return route.fulfill({ json: {
        employee: { id: 'one', bitrix_id: 36, name: 'Андрей Абрамов' }, head_departments: ['Контроль качества'], accessible_articles: 28, points: 120,
        access: [{ id: 'article', type: 'article', title: 'Стандарты погрузо-разгрузочных работ', source: 'employee' }],
        assignments: [{ id: 'assignment', title: 'Знакомство с приложением', target_type: 'course', status: 'completed', assigned_at: '2026-12-20T10:00:00Z', completed_at: '2026-12-21T10:00:00Z' }],
        activity: [{ id: 'event', at: '2026-12-25T10:00:00Z', type: 'view_material', title: 'Стандарты погрузо-разгрузочных работ' }],
        rewards: [{ id: 'reward', at: '2026-12-25T10:00:00Z', points: 120, title: 'Тест по безопасности' }] } })
      return route.fulfill({ json: [] })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'Админка' }).click()
    await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Сотрудники' }).click()
    await expect(page.getByRole('heading', { name: 'Сотрудники' })).toBeVisible()
    await expect(page.locator('.emp-metric')).toHaveCount(4)
    await page.screenshot({ path: `test-results/employees-list-${viewport.width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Оргструктура' }).click()
    await expect(page.getByRole('heading', { name: 'Оргструктура' })).toBeVisible()
    await expect(page.locator('.emp-org-card')).toHaveCount(2)
    await page.screenshot({ path: `test-results/employees-org-${viewport.width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Свернуть подотделы Контроль качества' }).click()
    await expect(page.locator('.emp-org-card')).toHaveCount(1)
    await page.getByRole('button', { name: 'Показать подотделы Контроль качества' }).click()
    await page.getByRole('button', { name: 'Выбрать отдел Группа проверки' }).click()
    await expect(page.locator('.emp-org-details h2')).toHaveText('Группа проверки')
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByRole('button', { name: 'Роль', exact: true }).click()
    await expect(page.getByRole('listbox', { name: 'Роль' })).toBeVisible()
    await page.getByRole('option', { name: 'Разработчик' }).click()
    await page.locator('.emp-segment').getByRole('button', { name: 'Рейтинг' }).click()
    await expect(page.getByRole('heading', { name: 'Сотрудники' })).toBeVisible()
    await expect(page.locator('.emp-metric')).toHaveCount(4)
    await expect(page.locator('.emp-segment').getByRole('button', { name: 'Рейтинг' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.emp-search input').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await page.screenshot({ path: `test-results/employees-ranking-${viewport.width}.png`, fullPage: true })
    await page.locator('.emp-segment').getByRole('button', { name: 'Сотрудники' }).click()
    await page.locator('.emp-list-row').first().click()
    await expect(page.getByRole('heading', { name: 'Андрей Абрамов' })).toBeVisible()
    await expect(page.locator('.emp-position')).toHaveText('Руководитель отдела контроля качества')
    for (const name of ['Доступ', 'Обучение', 'Активность', 'Баллы', 'Обзор']) {
      await page.getByRole('tab', { name }).click()
      await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
      await page.screenshot({ path: `test-results/employees-${name}-${viewport.width}.png`, fullPage: true })
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)
  })
}
