import { expect, test } from '@playwright/test'

test('statistics shows completed and unfinished assignments with a detailed evidence card', async ({ page }) => {
  const completed = { id: 'assignment-1', campaign_id: 'campaign-1', target_id: 'course-1',
    target_type: 'course', target_title: 'Безопасность', campaign_title: 'Запуск обучения',
    employee_id: 'employee-1', employee_name: 'Андрей Абрамов', bitrix_id: 36,
    position: 'Специалист', photo_url: null, revision_number: null, revision_date: null,
    status: 'completed', assigned_at: '2026-12-10T09:00:00Z', completed_at: '2026-12-12T10:30:00Z',
    due_at: '2026-12-20T12:00:00Z', snapshot_available: true, assigned: 2, completed: 1,
    exempted: 0, latest_completed_at: '2026-12-12T10:30:00Z' }
  const unfinished = { ...completed, id: 'assignment-2', employee_id: 'employee-2',
    employee_name: 'Павел Авдеенко', status: 'not_started', completed_at: null }
  await page.route('**/education-next/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'teacher', name: 'Преподаватель', role: 'teacher' } })
    if (path.endsWith('/admin/courses') || path.endsWith('/admin/reviews') ||
      path.endsWith('/admin/review-center/reviewers') || path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [] })
    if (path.endsWith('/admin/review-center/overview')) return route.fulfill({ json: {
      summary: { employees: 0, assignments: 0, completed: 0, not_started: 0, in_progress: 0,
        pending_review: 0, returned: 0, exempted: 0, overdue: 0, required_total: 0, required_done: 0, progress_percent: 0 },
      rows: [], total: 0, offset: 0, limit: 30 } })
    if (path.endsWith('/admin/review-center/statistics')) return route.fulfill({ json: {
      rows: [completed], total: 1, offset: 0, limit: 30,
      summary: { assigned: 2, completed: 1, employees: 2, targets: 1 } } })
    if (path.endsWith('/admin/review-center/statistics/assignments')) return route.fulfill({ json: {
      rows: [completed, unfinished], total: 2, offset: 0, limit: 50 } })
    if (path.endsWith('/admin/review-center/statistics/assignments/assignment-1')) return route.fulfill({ json: {
      ...completed, confirmation_method: 'test', sections: [{ id: 'section-1', title: 'Введение',
        items: [{ id: 'item-1', title: 'Тест', kind: 'test', required: true,
          completed_at: '2026-12-12T10:30:00Z' }] }],
      attempts: [{ id: 'attempt-1', attempt_no: 1, status: 'passed', correct_count: 2,
        auto_count: 2, reward_points: 10, started_at: '2026-12-12T10:00:00Z',
        submitted_at: '2026-12-12T10:30:00Z', review_id: null }],
      history: [], review_decisions: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'Центр проверок' }).click()
  await page.getByRole('button', { name: 'Статистика' }).click()
  await expect(page.getByRole('heading', { name: 'Статистика · Курсы' })).toBeVisible()
  await page.getByRole('button', { name: 'Открыть Безопасность' }).click()
  await expect(page.getByRole('button', { name: 'Открыть прохождение: Павел Авдеенко' })).toBeVisible()
  await page.getByRole('button', { name: 'Открыть прохождение: Андрей Абрамов' }).click()
  await expect(page.getByRole('heading', { name: 'Программа на момент назначения' })).toBeVisible()
  await expect(page.getByText('Тест', { exact: true }).last()).toBeVisible()
  await expect(page.getByText('10 баллов')).toBeVisible()
  await page.screenshot({ path: 'test-results/review-statistics-evidence.png', fullPage: true })
})
