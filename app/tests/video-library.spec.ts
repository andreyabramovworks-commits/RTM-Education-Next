import { expect, test } from '@playwright/test'

test('video library includes videos from nested folders after opening a parent folder', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'one', name: 'Пользователь', role: 'employee', onboarding_seen: true } })
    if (url.pathname.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'parent', parent_id: null, title: 'Обучение', description: '' },
        { id: 'child', parent_id: 'parent', title: 'Монтаж', description: '' }],
      articles: url.searchParams.get('videos_only') === 'true' && url.searchParams.get('folder_id') === 'parent'
        ? [{ id: 'video', folder_id: 'child', title: 'Сборка каркаса', summary: '', is_video: true,
          video_asset_ids: ['asset'], updated_at: '2026-12-25T00:00:00Z' }] : [], has_more: false,
    } })
    if (url.pathname.endsWith('/media/asset/info')) return route.fulfill({ json: {
      id: 'asset', embed_url: 'https://rutube.ru/play/embed/example/', file_url: null, thumbnail_url: null,
    } })
    if (url.pathname.endsWith('/my/assignments')) return route.fulfill({ json: [] })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'База знаний' }).first().click()
  await page.getByRole('button', { name: 'Папка Обучение' }).click()
  await page.getByRole('button', { name: 'Видеотека' }).click()
  await expect(page.getByRole('button', { name: 'Смотреть видео: Сборка каркаса' })).toBeVisible()
  await expect(page.locator('.knowledge-video-folder')).toHaveText('Монтаж')
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`video library renders and plays at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.route('**/education-next/api/**', route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/auth/me')) return route.fulfill({ json: { id: 'one', name: 'Пользователь', role: 'employee', onboarding_seen: true } })
      if (url.pathname.endsWith('/knowledge') && url.searchParams.get('limit') === '0') return route.fulfill({ json: { folders: [{ id: 'folder', parent_id: null, title: '- Общие документы компании', description: '' }], articles: [], has_more: false } })
      if (url.pathname.endsWith('/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder', parent_id: null, title: '- Общие документы компании', description: '' }], articles: url.searchParams.get('videos_only') ? [{ id: 'video', folder_id: 'folder', title: 'Как подать заявление на отпуск с телефона', summary: 'Подача заявления на отпуск с телефона.', is_video: true, video_asset_ids: ['asset'], updated_at: '2026-12-25T00:00:00Z' }] : [], has_more: false } })
      if (url.pathname.endsWith('/media/asset/info')) return route.fulfill({ json: { id: 'asset', embed_url: 'https://rutube.ru/play/embed/example/', file_url: null, thumbnail_url: '/education-next/api/media/asset/thumbnail' } })
      if (url.pathname.endsWith('/media/asset/thumbnail')) return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64') })
      if (url.pathname.endsWith('/my/assignments')) return route.fulfill({ json: [] })
      return route.fulfill({ json: [] })
    })
    await page.goto('/')
    await page.getByRole('button', { name: 'База знаний' }).first().click()
    await page.getByRole('button', { name: 'Видеотека' }).click()
    await expect(page.getByRole('button', { name: 'Смотреть видео: Как подать заявление на отпуск с телефона' })).toBeVisible()
    await expect(page.locator('.knowledge-video-card')).toHaveCount(1)
    await expect(page.locator('.knowledge-video-folder')).toHaveText('Общие документы компании')
    await expect(page.locator('.knowledge-video-poster img')).toHaveAttribute('src', '/education-next/api/media/asset/thumbnail')
    await expect.poll(() => page.locator('.knowledge-video-poster img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await page.screenshot({ path: `test-results/video-library-${viewport.width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Смотреть видео: Как подать заявление на отпуск с телефона' }).click()
    await expect(page.getByRole('dialog', { name: 'Как подать заявление на отпуск с телефона' })).toBeVisible()
    await page.screenshot({ path: `test-results/video-player-${viewport.width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Повернуть видео' }).click()
    await expect(page.getByRole('dialog')).toHaveClass(/is-rotated/)
    await page.getByRole('button', { name: 'Вернуть положение' }).click()
    await page.getByRole('button', { name: 'На весь экран' }).click()
    await expect(page.getByRole('dialog')).toHaveClass(/is-expanded/)
    if (viewport.width === 390) await expect(page.getByRole('dialog')).toHaveClass(/is-rotated/)
    await page.screenshot({ path: `test-results/video-fullscreen-${viewport.width}.png` })
    const frame = await page.getByRole('dialog').locator('iframe').boundingBox()
    expect(frame).not.toBeNull()
    expect(frame!.x).toBeGreaterThanOrEqual(-1)
    expect(frame!.y).toBeGreaterThanOrEqual(-1)
    expect(frame!.x + frame!.width).toBeLessThanOrEqual(viewport.width + 1)
    expect(frame!.y + frame!.height).toBeLessThanOrEqual(viewport.height + 1)
    await page.getByRole('button', { name: 'Свернуть' }).click()
    await expect(page.getByRole('dialog')).not.toHaveClass(/is-expanded/)
    await page.getByRole('button', { name: 'Закрыть видео' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}
