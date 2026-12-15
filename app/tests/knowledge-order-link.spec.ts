import { expect, test } from '@playwright/test'

test('folders reorder among siblings and keep their order after reload', async ({ page }) => {
  const folders = ['Альфа', 'Бета', 'Гамма'].map((title, index) => ({ id: `folder-${index}`, parent_id: null, title, description: '', sort_order: index + 1 }))
  let saved: string[] = []
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge/folders/order') && route.request().method() === 'PUT') {
      saved = route.request().postDataJSON().folder_ids
      folders.forEach(folder => { folder.sort_order = saved.indexOf(folder.id) + 1 })
      return route.fulfill({ json: { folders } })
    }
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders, articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Гамма' }).dragTo(page.getByRole('button', { name: 'Папка Альфа' }), { targetPosition: { x: 80, y: 2 } })
  await expect.poll(() => saved).toEqual(['folder-2', 'folder-0', 'folder-1'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.locator('.knowledge-object-title b').first()).toHaveText('Гамма')
})

test('article link dialog inserts a named blue link for the reader', async ({ page }) => {
  const article = { id: 'article-1', folder_id: 'folder-1', title: 'Памятка', summary: '', row_version: 1,
    body: { type: 'doc', content: [{ type: 'paragraph' }] } as object }
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge/articles/article-1') && route.request().method() === 'PUT') {
      article.body = route.request().postDataJSON().body
      article.row_version += 1
      return route.fulfill({ json: article })
    }
    if (path.endsWith('/admin/knowledge') || path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Документы', description: '' }], articles: [article],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).dblclick()
  await page.getByRole('button', { name: 'Статья Памятка' }).dblclick()
  await expect(page.locator('.knowledge-article-topbar').getByRole('button', { name: 'Открыть доступ к статье' })).toBeVisible()
  await expect(page.locator('.knowledge-article-topbar').getByRole('button', { name: /История редакций и кампании/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Переместить статью' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ссылка', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить ссылку' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Ссылка HTTPS' }).fill('https://example.com/guide')
  await dialog.getByRole('textbox', { name: 'Название ссылки' }).fill('Открыть инструкцию')
  await dialog.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.locator('.article-editor a[href="https://example.com/guide"]')).toHaveText('Открыть инструкцию')
  await expect.poll(() => JSON.stringify(article.body)).toContain('Открыть инструкцию')
  await page.getByRole('button', { name: 'К обучению' }).click()
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Документы' }).click()
  await page.getByRole('button', { name: 'Статья Памятка' }).click()
  await expect(page.locator('.article-editor a[href="https://example.com/guide"]')).toHaveText('Открыть инструкцию')
})
