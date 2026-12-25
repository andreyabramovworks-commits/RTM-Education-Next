import { expect, test } from '@playwright/test'

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`video library renders and plays at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.route('**/education-next/api/**', route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'one', name: 'Пользователь', role: 'employee', onboarding_seen: true } })
      if (url.pathname.endsWith('/knowledge') && url.searchParams.get('limit') === '0') return route.fulfill({ json: { folders: [{ id: 'folder', parent_id: null, title: 'Общие документы компании', description: '' }], articles: [], has_more: false } })
      if (url.pathname.endsWith('/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder', parent_id: null, title: 'Общие документы компании', description: '' }], articles: url.searchParams.get('videos_only') ? [{ id: 'video', folder_id: 'folder', title: 'Как подать заявление на отпуск с телефона', summary: 'Подача заявления на отпуск с телефона.', is_video: true, video_asset_ids: ['asset'], updated_at: '2026-12-25T00:00:00Z' }] : [], has_more: false } })
      if (url.pathname.endsWith('/media/asset/info')) return route.fulfill({ json: { id: 'asset', embed_url: 'https://rutube.ru/play/embed/example/', file_url: null, thumbnail_url: null } })
      if (url.pathname.endsWith('/my/assignments')) return route.fulfill({ json: [] })
      return route.fulfill({ json: [] })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'База знаний' }).first().click()
    await page.getByRole('button', { name: 'Видеотека' }).click()
    await expect(page.getByRole('button', { name: 'Смотреть видео: Как подать заявление на отпуск с телефона' })).toBeVisible()
    await expect(page.locator('.knowledge-video-card')).toHaveCount(1)
    await page.screenshot({ path: `test-results/video-library-${viewport.width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Смотреть видео: Как подать заявление на отпуск с телефона' }).click()
    await expect(page.getByRole('dialog', { name: 'Как подать заявление на отпуск с телефона' })).toBeVisible()
    await page.getByRole('button', { name: 'Закрыть видео' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}
