import { expect, test } from '@playwright/test'

test('folders move into each other by left-button drag and through the location panel', async ({ page }) => {
  let parentA: string | null = null
  const previews: { target_type: string; target_id: string; destination_id: string | null }[] = []
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'folder-a', parent_id: parentA, title: 'Папка А', description: '' },
      { id: 'folder-b', parent_id: null, title: 'Папка Б', description: '' },
    ], articles: [] } })
    if (path.endsWith('/admin/knowledge/move-preview')) {
      previews.push(route.request().postDataJSON())
      return route.fulfill({ json: { affected_article_count: 0, gained: [], lost: [] } })
    }
    if (path.endsWith('/admin/knowledge/folders/folder-a/parent')) {
      const payload = route.request().postDataJSON() as { parent_id: string | null; confirmed: boolean }
      expect(payload.confirmed).toBe(true)
      parentA = payload.parent_id
      return route.fulfill({ json: { id: 'folder-a', parent_id: parentA, title: 'Папка А', description: '' } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  const folderA = page.getByRole('button', { name: 'Папка Папка А' })
  const folderB = page.getByRole('button', { name: 'Папка Папка Б' })
  await expect(folderA).toBeVisible()
  await folderA.dragTo(folderB)
  await expect(page.getByRole('dialog', { name: 'Перемещение объекта Папка А' })).toBeVisible()
  await expect.poll(() => previews.at(-1)?.destination_id).toBe('folder-b')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('dialog', { name: 'Перемещение объекта Папка А' }).getByRole('button', { name: 'Переместить' }).click()
  await expect(folderA).toHaveCount(0)
  await folderB.locator('.knowledge-object-title').dblclick()
  await expect(folderA).toBeVisible()
  await folderA.click()
  await page.getByRole('button', { name: 'Переместить через панель' }).click()
  const panel = page.getByRole('dialog', { name: 'Перемещение объекта Папка А' })
  await panel.getByRole('button', { name: 'Выбрать корень Базы знаний' }).click()
  await panel.getByRole('button', { name: 'Проверить доступ' }).click()
  await expect.poll(() => previews.at(-1)?.destination_id).toBe(null)
  page.once('dialog', dialog => dialog.accept())
  await panel.getByRole('button', { name: 'Переместить' }).click()
  await page.getByRole('navigation', { name: 'Путь по Базе знаний' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(folderA).toBeVisible()
})

test('explorer actions open in a row menu and access opens in a dialog', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'folder-one', parent_id: null, title: 'Папка с очень длинным названием, которое должно оставаться внутри карточки сетки', description: '' },
    ], articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  const title = 'Папка с очень длинным названием, которое должно оставаться внутри карточки сетки'
  await page.getByRole('button', { name: `Действия: ${title}` }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.getByRole('menuitem', { name: 'Настроить доступ' }).click()
  await expect(page.getByRole('dialog', { name: `Доступ — ${title}` })).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть окно доступа' }).click()
  await page.getByRole('button', { name: 'Сетка' }).click()
  const card = page.getByRole('button', { name: `Папка ${title}` })
  const cardBox = await card.boundingBox()
  const titleBox = await card.locator('.knowledge-object-title b').boundingBox()
  expect(cardBox && titleBox && titleBox.x + titleBox.width <= cardBox.x + cardBox.width).toBeTruthy()
  const search = await page.getByRole('textbox', { name: 'Поиск в Базе знаний' }).boundingBox()
  const scope = await page.getByRole('button', { name: /Эта папка/ }).boundingBox()
  expect(search && scope && scope.x - (search.x + search.width) < 20).toBeTruthy()
})

test('copy dialog previews content and creates an independent folder', async ({ page }) => {
  let copied = false
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'source', parent_id: null, title: 'Исходная папка', description: '' },
      ...(copied ? [{ id: 'copy', parent_id: null, title: 'Копия — Исходная папка', description: '' }] : []),
    ], articles: [] } })
    if (path.endsWith('/admin/knowledge/copy-preview')) {
      const body = route.request().postDataJSON() as { target_type: string; target_id: string; title: string }
      expect(body).toMatchObject({ target_type: 'folder', target_id: 'source', title: 'Копия — Исходная папка' })
      return route.fulfill({ json: { title: body.title, folder_count: 1, article_count: 0, access: 'Права не копируются' } })
    }
    if (path.endsWith('/admin/knowledge/copy')) {
      expect(route.request().postDataJSON()).toMatchObject({ confirmed: true, target_id: 'source' })
      copied = true
      return route.fulfill({ status: 201, json: { id: 'copy', folder_count: 1, article_count: 0 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Действия: Исходная папка' }).click()
  await page.getByRole('menuitem', { name: 'Копировать' }).click()
  const dialog = page.getByRole('dialog', { name: 'Копирование объекта' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Проверить состав' }).click()
  await expect(dialog).toContainText('Будет создано: 1 папок и 0 статей')
  await dialog.getByRole('button', { name: 'Создать копию' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Папка Копия — Исходная папка' })).toBeVisible()
})

test('trash dialog shows affected content and restores a folder', async ({ page }) => {
  let trashed = false
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: trashed ? [] : [
      { id: 'source', parent_id: null, title: 'Исходная папка', description: '' },
    ], articles: [] } })
    if (path.endsWith('/admin/knowledge/trash-preview')) return route.fulfill({ json: {
      title: 'Исходная папка', folder_count: 2, article_count: 3, message: 'История сохранится',
    } })
    if (path.endsWith('/admin/knowledge/trash') && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ target_type: 'folder', target_id: 'source', confirmed: true })
      trashed = true
      return route.fulfill({ json: { id: 'source', folder_count: 2, article_count: 3 } })
    }
    if (path.endsWith('/admin/knowledge/trash')) return route.fulfill({ json: { folders: trashed ? [
      { id: 'source', parent_id: null, title: 'Исходная папка', deleted_at: '2026-12-11T12:00:00Z' },
    ] : [], articles: [] } })
    if (path.endsWith('/admin/knowledge/restore')) {
      expect(route.request().postDataJSON()).toMatchObject({ target_type: 'folder', target_id: 'source', confirmed: true })
      trashed = false
      return route.fulfill({ json: { id: 'source', destination_id: null } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Действия: Исходная папка' }).click()
  await page.getByRole('menuitem', { name: 'В Корзину' }).click()
  const confirm = page.getByRole('dialog', { name: 'Перемещение в Корзину' })
  await expect(confirm).toContainText('2 папок и 3 статей')
  await confirm.getByRole('button', { name: 'Переместить в Корзину' }).click()
  await expect(page.getByRole('button', { name: 'Папка Исходная папка' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Корзина', exact: true }).click()
  const trash = page.getByRole('dialog', { name: 'Корзина Базы знаний' })
  await trash.getByRole('button', { name: /Исходная папка/ }).click()
  await trash.getByRole('button', { name: 'Восстановить' }).click()
  await expect(page.getByRole('button', { name: 'Папка Исходная папка' })).toBeVisible()
})
