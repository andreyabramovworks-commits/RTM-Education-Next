# Карта RTM Education Next
<!-- Requirements traceability: REQ-244 -->

Карта помогает выбрать **какие файлы читать для задачи**. Она не заменяет проверку кода: связи graphify с пометкой `INFERRED` служат подсказками, а поведение и права подтверждаются исходниками и тестами.

## Открыть

- [Наглядная схема приложения](backend/app/static/project-map.html) — крупные части, их связи и исходные файлы. Эта же схема доступна в **Админка → Настройки → Карта приложения**.
- [Интерактивный граф кода](graphify-out/graph.html) — файлы, символы, вызовы и зависимости. В админке переключатель «Связи кода» открывает его копию.
- [Отчёт graphify](graphify-out/GRAPH_REPORT.md) и [данные графа](graphify-out/graph.json) — поиск и проверка связей.
- [Исходник наглядной схемы](docs/project-map.architecture.json) — редактировать при изменении границ системы.

## С чего начать поиск

| Задача | Открыть сначала | Затем | Проверки |
| --- | --- | --- | --- |
| Навигация, роли, общая оболочка | `app/src/CourseApp.tsx`, `backend/app/auth.py`, `backend/app/permissions.py` | `backend/app/main.py`, `app/src/App.css` | `app/tests/role-navigation.spec.ts`, `backend/tests/test_identity.py` |
| База знаний и видеотека | `app/src/KnowledgePanel.tsx`, `backend/app/knowledge.py` | `backend/app/media.py`, `backend/app/models.py` | `app/tests/knowledge-explorer.spec.ts`, `backend/tests/test_knowledge_integration.py` |
| Статьи и Google Docs | `app/src/CourseArticleEditor.tsx`, `backend/app/google_reader.py` | `app/src/GoogleBlock.tsx`, `backend/app/google_documents.py` | `app/tests/knowledge-create-media.spec.ts`, `backend/tests/test_google_documents.py` |
| Курсы и назначения | `app/src/CourseApp.tsx`, `backend/app/course_program.py`, `backend/app/campaigns.py` | `app/src/CampaignWizard.tsx`, `backend/app/learning.py` | `backend/tests/test_campaigns_integration.py`, `app/tests/role-navigation.spec.ts` |
| Тесты, ответы, проверки, баллы | `app/src/TestEditor.tsx`, `backend/app/tests_authoring.py`, `backend/app/tests_learning.py` | `app/src/ReviewPanel.tsx`, `backend/app/reviews.py`, `backend/app/test_rewards.py` | `backend/tests/test_tests_integration.py`, `backend/tests/test_review_center_overview.py` |
| Сотрудники и оргструктура | `app/src/EmployeesPanel.tsx`, `backend/app/employees.py` | `backend/app/directory.py`, `backend/app/models.py` | `app/tests/employees-panel.spec.ts`, `backend/tests/test_department_head_access.py` |
| Фоновые процессы и интеграции | `backend/app/worker.py`, `backend/app/bitrix_delivery.py` | `backend/app/directory.py`, `backend/app/google_documents.py` | `backend/tests/test_bitrix_integration.py` |
| Админские настройки и карта | `app/src/SettingsPanel.tsx`, `backend/app/settings.py` | `app/src/SettingsPanel.css`, `docs/project-map.architecture.json` | `backend/tests/test_settings_map.py` |
| База данных и выкладка | `backend/app/models.py`, `backend/migrations/versions/`, `compose.yaml` | `deploy/update-from-main.sh`, `deploy/production.compose.yaml`, `deploy/next-bitrix/Caddyfile.next` (встраивание в Bitrix24 и карты в админке) | `backend/tests/`, `python RTM-Education-Next-spec/scripts/validate_spec.py` |

Перед изменением требований свериться с `RTM-Education-Next-spec/docs/CURRENT_MVP_BASELINE.md`, `DECISIONS.md` и `REQUIREMENTS_TRACEABILITY.md`.

## Точные вопросы к графу

Из корня проекта:

```text
graphify query "How does employee access to a knowledge article work?" --budget 1200
graphify def current_employee
graphify callers rutube_thumbnail
graphify importers app/src/KnowledgePanel.tsx
graphify tests Employee
```

Начинайте с этой таблицы или `graphify query`, затем читайте только найденные файлы и строки. Для буквальных UI-подписей, конфигурации и комментариев используйте `rg`.

## Поддержка актуальности

После правки исходников выполнить `pwsh -NoProfile -File scripts/update_project_map.ps1` (или `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/update_project_map.ps1`). Скрипт обновляет граф graphify и копию для админки. Если изменились компоненты, связи или ответственность разделов, также исправить `docs/project-map.architecture.json`, затем выполнить скрипт с `-Diagram`. При добавлении нового сценария обновить таблицу выше. Проверить `python scripts/check_project_map.py` перед завершением задачи.

Граф кода создаётся из AST без внешней модели. Картинки, приватные данные и медиа в него не включаются. HTML graphify использует библиотеку vis-network с CDN; локальные JSON и отчёт доступны без неё.
