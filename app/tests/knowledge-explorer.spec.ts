import { expect, test } from '@playwright/test'

test('learner knowledge keeps search on the left and opens a Google article without duplicate chrome', async ({ page }) => {
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'learner', name: 'Сотрудник', role: 'employee' } })
    if (path.endsWith('/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '' }],
      articles: [{ id: 'article-1', folder_id: 'folder-1', title: 'Описание должности', summary: '', row_version: 1,
        body: { type: 'doc', content: [{ type: 'google_document', attrs: { fileId: 'doc12345678' } }] } }],
    } })
    if (path.endsWith('/google/articles/article-1/documents/doc12345678')) return route.fulfill({ json: {
      title: 'Исходный документ', revision_id: 'r1', fetched_at: '2026-12-14T10:00:00Z',
      blocks: [{ type: 'paragraph', style: 'NORMAL_TEXT', text: 'Содержание' }],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('navigation', { name: 'Разделы' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.getByRole('button', { name: 'Выбрать все видимые объекты' })).toHaveCount(0)
  await expect(page.locator('.knowledge-row-check')).toHaveCount(0)
  await expect(page.locator('.knowledge-toolbar .knowledge-search')).toHaveCSS('margin-left', '0px')
  await page.getByRole('button', { name: 'Папка Регламенты' }).click()
  await page.getByRole('button', { name: 'Статья Описание должности' }).click()
  await expect(page.getByRole('button', { name: 'К папке' })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Регламенты' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Описание должности' })).toHaveCount(0)
  await expect(page.locator('.google-embed')).toContainText('Содержание')
})

test('explorer menus close after use and grid cards keep only names and actions', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: {
      folders: [{ id: 'folder-1', parent_id: null, title: 'Длинное название папки для проверки переноса', description: '' }], articles: [],
    } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.getByRole('button', { name: 'Новая папка' })).toHaveCount(0)
  const create = page.locator('details.knowledge-create-menu').first()
  await create.locator('summary').click()
  await expect(create).toHaveAttribute('open', '')
  await page.getByRole('heading', { name: 'База знаний' }).click()
  await expect(create).not.toHaveAttribute('open', '')
  await create.locator('summary').click()
  await create.getByRole('button', { name: 'Новая папка' }).click()
  await expect(create).not.toHaveAttribute('open', '')
  await page.getByRole('button', { name: 'Отмена' }).click()
  await page.getByRole('button', { name: 'Сетка' }).click()
  const card = page.getByRole('button', { name: 'Папка Длинное название папки для проверки переноса' })
  await expect(card.locator('.knowledge-object-title b')).toBeVisible()
  await expect(card.locator('> span:nth-child(2)')).toBeHidden()
  await expect(card.getByRole('button', { name: /Действия:/ })).toBeVisible()
  const iconBox = await card.locator('.knowledge-folder-icon').boundingBox()
  const nameBox = await card.locator('.knowledge-object-title b').boundingBox()
  const actionBox = await card.getByRole('button', { name: /Действия:/ }).boundingBox()
  const cardBox = await card.boundingBox()
  expect(iconBox && nameBox && actionBox && cardBox && Math.abs(iconBox.y - nameBox.y) < 8 && actionBox.y > nameBox.y && actionBox.x + actionBox.width < cardBox.x + cardBox.width + 1).toBeTruthy()
})

test('administrator changes a knowledge folder workflow status from its pill', async ({ page }) => {
  let status = 'active'
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [{ id: 'folder-1', parent_id: null, title: 'Регламенты', description: '', workflow_status: status }], articles: [] } })
    if (path.endsWith('/admin/knowledge/folder/folder-1/workflow-status') && route.request().method() === 'PUT') {
      status = route.request().postDataJSON().status
      return route.fulfill({ json: { id: 'folder-1', workflow_status: status } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(page.locator('.knowledge-object-head').getByText('Статус', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Статус' }).click()
  const statusMenu = page.getByRole('listbox', { name: 'Статус' })
  await expect(statusMenu).toBeVisible()
  expect((await statusMenu.boundingBox())?.width).toBeGreaterThan(250)
  await page.getByRole('option', { name: 'На согласовании', exact: true }).click()
  await expect(page.locator('.knowledge-workflow.status-approval')).toContainText('На согласовании')
  expect(status).toBe('approval')
})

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
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  const folderA = page.getByRole('button', { name: 'Папка Папка А' })
  const folderB = page.getByRole('button', { name: 'Папка Папка Б' })
  await expect(folderA).toBeVisible()
  await page.locator('.knowledge-object-head').click({ button: 'right' })
  const createMenu = page.getByRole('menu', { name: 'Создать в текущей папке' })
  await expect(createMenu.getByRole('menuitem', { name: 'Создать папку' })).toBeVisible()
  await expect(createMenu.getByRole('menuitem', { name: 'Создать статью' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(createMenu).toHaveCount(0)
  await folderA.dragTo(folderB)
  await expect(page.getByRole('dialog', { name: 'Перемещение объекта Папка А' })).toBeVisible()
  await page.setViewportSize({ width: 1000, height: 540 })
  const compactDialog = page.getByRole('dialog', { name: 'Перемещение объекта Папка А' })
  const dialogBounds = await compactDialog.boundingBox()
  expect(dialogBounds && dialogBounds.y >= 0 && dialogBounds.y + dialogBounds.height <= 540).toBeTruthy()
  await compactDialog.getByRole('button', { name: 'Проверить доступ' }).scrollIntoViewIfNeeded()
  await expect(compactDialog.getByRole('button', { name: 'Проверить доступ' })).toBeInViewport()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(page.getByRole('textbox', { name: 'Название после перемещения' })).toHaveValue('Папка А')
  await expect.poll(() => previews.at(-1)?.destination_id).toBe('folder-b')
  await page.getByRole('dialog', { name: 'Перемещение объекта Папка А' }).getByRole('button', { name: 'Переместить' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect(folderA).toHaveCount(0)
  await folderB.locator('.knowledge-object-title').dblclick()
  await expect(folderA).toBeVisible()
  await folderA.click()
  await page.locator('details.knowledge-more-menu summary').click()
  await page.getByRole('button', { name: 'Переместить выбранное' }).click()
  const panel = page.getByRole('dialog', { name: 'Перемещение объекта Папка А' })
  await panel.getByRole('button', { name: 'Выбрать корень Базы знаний' }).click()
  await panel.getByRole('button', { name: 'Проверить доступ' }).click()
  await expect.poll(() => previews.at(-1)?.destination_id).toBe(null)
  await panel.getByRole('button', { name: 'Переместить' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await page.getByRole('navigation', { name: 'Путь по Базе знаний' }).getByRole('button', { name: 'База знаний' }).click()
  await expect(folderA).toBeVisible()
})

test('a name conflict offers an atomic rename during folder move', async ({ page }) => {
  let moved = false
  await page.route('**/education-next/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'source', parent_id: moved ? 'destination' : null, title: moved ? 'Новая папка' : 'Исходная', description: '' },
      { id: 'destination', parent_id: null, title: 'Назначение', description: '' },
      { id: 'occupied', parent_id: 'destination', title: 'Исходная', description: '' },
    ], articles: [] } })
    if (path.endsWith('/admin/knowledge/move-preview')) {
      const payload = route.request().postDataJSON() as { title: string; destination_id: string }
      if (payload.destination_id === 'destination' && payload.title === 'Исходная') return route.fulfill({ status: 409, json: { detail: 'В этой папке уже есть объект с таким именем' } })
      return route.fulfill({ json: { gained: [], lost: [], affected_article_count: 0 } })
    }
    if (path.endsWith('/admin/knowledge/folders/source/parent')) {
      const payload = route.request().postDataJSON() as { title: string; parent_id: string; confirmed: boolean }
      expect(payload).toMatchObject({ title: 'Новая папка', parent_id: 'destination', confirmed: true })
      moved = true
      return route.fulfill({ json: { id: 'source', parent_id: 'destination', title: 'Новая папка' } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Исходная' }).dragTo(page.getByRole('button', { name: 'Папка Назначение' }))
  const dialog = page.getByRole('dialog', { name: 'Перемещение объекта Исходная' })
  await expect(dialog.getByRole('alert')).toContainText('В этой папке уже есть объект с таким именем')
  await dialog.getByRole('textbox', { name: 'Название после перемещения' }).fill('Новая папка')
  await dialog.getByRole('button', { name: 'Проверить доступ' }).click()
  await dialog.getByRole('button', { name: 'Переместить' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await page.getByRole('button', { name: 'Папка Назначение' }).dblclick()
  await expect(page.getByRole('button', { name: 'Папка Новая папка' })).toBeVisible()
})

test('keyboard selection supports space, a range and all visible items', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'a', parent_id: null, title: 'Папка А', description: '' },
      { id: 'b', parent_id: null, title: 'Папка Б', description: '' },
      { id: 'c', parent_id: null, title: 'Папка В', description: '' },
    ], articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  const first = page.getByRole('button', { name: 'Папка Папка А' })
  await first.focus()
  await page.keyboard.press('Space')
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(page.getByRole('status').filter({ hasText: 'Выбрано: 3' })).toBeVisible()
  await page.getByRole('button', { name: 'Папка Папка Б' }).focus()
  await page.keyboard.press('Control+Space')
  await expect(page.getByRole('status').filter({ hasText: 'Выбрано: 2' })).toBeVisible()
  await page.keyboard.press('Control+a')
  await expect(page.getByRole('status').filter({ hasText: 'Выбрано: 3' })).toBeVisible()
})

test('explorer actions open in a row menu and access opens in a dialog', async ({ page }) => {
  const grants: { subject_type: string; subject_id: string }[] = []
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/admin/knowledge/grants') && route.request().method() === 'POST') {
      grants.push(route.request().postDataJSON())
      return route.fulfill({ json: {} })
    }
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/employees/departments')) return route.fulfill({ json: [
      { id: 10, parent_id: null, title: 'Маркетинг' }, { id: 11, parent_id: 10, title: 'Продажи' },
      { id: 12, parent_id: 10, title: 'Реклама' }, { id: 13, parent_id: 10, title: 'Контент' },
      { id: 14, parent_id: 10, title: 'Бренд' }, { id: 15, parent_id: 10, title: 'Аналитика' },
      { id: 16, parent_id: 10, title: 'Дизайн' },
    ] })
    if (path.endsWith('/admin/employees/grant-directory')) return route.fulfill({ json: [
      { bitrix_id: 36, name: 'Андрей Абрамов', photo_url: 'https://example.com/avatar.png', department_ids: [10] },
      { bitrix_id: 37, name: 'Иван Иванов', photo_url: null, department_ids: [10] },
    ] })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'folder-one', parent_id: null, title: 'Папка с очень длинным названием, которое должно оставаться внутри карточки сетки', description: '' },
    ], articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  const title = 'Папка с очень длинным названием, которое должно оставаться внутри карточки сетки'
  await page.getByRole('button', { name: `Действия: ${title}` }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  const actionMenu = page.locator('.knowledge-object-menu-portal')
  await expect(actionMenu).toBeVisible()
  expect(await actionMenu.evaluate(element => element.parentElement === document.body)).toBe(true)
  const menuBox = await actionMenu.boundingBox()
  expect(menuBox && menuBox.y >= 0 && menuBox.y + menuBox.height <= page.viewportSize()!.height).toBeTruthy()
  await page.getByRole('menuitem', { name: 'Настроить доступ' }).click()
  const access = page.getByRole('dialog', { name: `Доступ — ${title}` })
  await expect(access).toBeVisible()
  await access.getByRole('button', { name: 'Сотрудники', exact: true }).click()
  await expect(page.getByRole('listbox', { name: 'Сотрудники' }).getByRole('option', { name: 'Андрей Абрамов' }).locator('.grant-avatar img')).toHaveCount(1)
  await page.getByRole('textbox', { name: 'Поиск: Сотрудники' }).fill('Иван')
  await page.getByRole('listbox', { name: 'Сотрудники' }).getByRole('option', { name: 'Иван Иванов' }).click()
  await page.getByRole('textbox', { name: 'Поиск: Сотрудники' }).fill('')
  await page.getByRole('listbox', { name: 'Сотрудники' }).getByRole('option', { name: 'Андрей Абрамов' }).click()
  await page.keyboard.press('Escape')
  await access.getByRole('button', { name: 'Отделы со всеми подотделами' }).click()
  await expect(page.getByRole('listbox', { name: 'Отделы со всеми подотделами' }).getByRole('option', { name: /Маркетинг/ }).locator('.grant-subdept-chip')).toHaveCount(5)
  await page.getByRole('listbox', { name: 'Отделы со всеми подотделами' }).getByRole('option', { name: /Маркетинг/ }).click()
  await page.keyboard.press('Escape')
  await access.getByRole('button', { name: 'Только сотрудники отделов' }).click()
  await expect(page.getByRole('listbox', { name: 'Только сотрудники отделов' }).getByRole('option', { name: /Маркетинг/ }).locator('.grant-avatar')).toHaveCount(2)
  await page.getByRole('listbox', { name: 'Только сотрудники отделов' }).getByRole('option', { name: /Маркетинг/ }).click()
  await page.getByRole('listbox', { name: 'Только сотрудники отделов' }).getByRole('option', { name: /Продажи/ }).click()
  await page.keyboard.press('Escape')
  await access.getByRole('button', { name: 'Открыть доступ' }).click()
  await page.getByRole('dialog', { name: 'Подтвердите действие' }).getByRole('button', { name: 'Подтвердить' }).click()
  await expect.poll(() => grants.map(grant => `${grant.subject_type}:${grant.subject_id}`)).toEqual(['employee:37', 'employee:36', 'department:10', 'department:11', 'subdepartment:10'])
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
  await page.goto('/', { waitUntil: 'domcontentloaded' })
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
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Действия: Исходная папка' }).click()
  await page.getByRole('menuitem', { name: 'В Корзину' }).click()
  const confirm = page.getByRole('dialog', { name: 'Перемещение в Корзину' })
  await expect(confirm).toContainText('2 папок и 3 статей')
  await confirm.getByRole('button', { name: 'Переместить в Корзину' }).click()
  await expect(page.getByRole('button', { name: 'Папка Исходная папка' })).toHaveCount(0)
  await page.locator('.knowledge-more-menu summary').click()
  await page.getByRole('button', { name: 'Корзина', exact: true }).click()
  const trash = page.getByRole('dialog', { name: 'Корзина Базы знаний' })
  await trash.getByRole('button', { name: /Исходная папка/ }).click()
  await trash.getByRole('button', { name: 'Восстановить' }).click()
  await expect(page.getByRole('button', { name: 'Папка Исходная папка' })).toBeVisible()
})

test('mixed selection moves together after one preview and confirmation', async ({ page }) => {
  let moved = false
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'source', parent_id: null, title: 'Источник', description: '' },
      { id: 'folder', parent_id: moved ? 'destination' : 'source', title: 'Папка', description: '' },
      { id: 'destination', parent_id: null, title: 'Приёмник', description: '' },
    ], articles: [{ id: 'article', folder_id: moved ? 'destination' : 'source', title: 'Статья', summary: '', body: { type: 'doc' }, row_version: 1 }] } })
    if (path.endsWith('/admin/knowledge/bulk-preview')) {
      expect(route.request().postDataJSON()).toMatchObject({ action: 'move', destination_id: 'destination' })
      return route.fulfill({ json: { item_count: 2, folder_count: 1, article_count: 1, gained: [], lost: [], affected_article_count: 1 } })
    }
    if (path.endsWith('/admin/knowledge/bulk')) {
      const body = route.request().postDataJSON() as { action: string; confirmed: boolean; items: { target_type: string; target_id: string }[] }
      expect(body.action).toBe('move')
      expect(body.confirmed).toBe(true)
      expect(body.items).toEqual(expect.arrayContaining([{ target_type: 'folder', target_id: 'folder' }, { target_type: 'article', target_id: 'article' }]))
      moved = true
      return route.fulfill({ json: { item_count: 2, folder_count: 1, article_count: 1, gained: [], lost: [], affected_article_count: 1 } })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Источник' }).dblclick()
  await page.getByRole('button', { name: 'Папка Папка' }).click()
  await page.getByRole('button', { name: 'Статья Статья' }).click({ modifiers: ['Control'] })
  await page.getByRole('button', { name: 'Переместить выбранное' }).click()
  const dialog = page.getByRole('dialog', { name: 'Массовое действие' })
  await dialog.getByRole('combobox', { name: 'Папка назначения' }).selectOption('destination')
  await dialog.getByRole('button', { name: 'Проверить' }).click()
  await expect(dialog).toContainText('2 объектов; затронуто 1 папок и 1 статей')
  await dialog.getByRole('button', { name: 'Переместить' }).click()
  await expect(page.getByRole('button', { name: 'Папка Папка' })).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Путь по Базе знаний' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка Приёмник' }).dblclick()
  await expect(page.getByRole('button', { name: 'Папка Папка' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Статья Статья' })).toBeVisible()
})

test('dragging a selected item opens bulk move for the whole selection', async ({ page }) => {
  await page.route('**/education-next/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'admin', name: 'Администратор', role: 'admin' } })
    if (path.endsWith('/admin/knowledge')) return route.fulfill({ json: { folders: [
      { id: 'a', parent_id: null, title: 'А', description: '' },
      { id: 'b', parent_id: null, title: 'Б', description: '' },
      { id: 'target', parent_id: null, title: 'Цель', description: '' },
    ], articles: [] } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Админка' }).click()
  await page.getByRole('navigation', { name: 'Разделы админки' }).getByRole('button', { name: 'База знаний' }).click()
  await page.getByRole('button', { name: 'Папка А' }).click()
  await page.getByRole('button', { name: 'Папка Б' }).click({ modifiers: ['Control'] })
  await page.getByRole('button', { name: 'Папка А' }).dragTo(page.getByRole('button', { name: 'Папка Цель' }))
  const dialog = page.getByRole('dialog', { name: 'Массовое действие' })
  await expect(dialog).toContainText('2 объектов')
  await expect(dialog.getByRole('combobox', { name: 'Папка назначения' })).toHaveValue('target')
})
