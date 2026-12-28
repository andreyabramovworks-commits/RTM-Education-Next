# Graph Report - RTM-Education-Next  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1479 nodes · 4980 edges · 55 communities (41 shown, 14 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 754 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Graph Freshness
- Source snapshot SHA-256: `824d960432df6b66f159acd5b8bb0a90acd62827f6114202622c36fd28e779f4`
- Run `python scripts/check_project_map.py` to verify current source files.

## Community Hubs (Navigation)
- models.py
- knowledge.py
- sqlalchemy
- google_reader.py
- media.py
- campaigns.py
- KnowledgePanel
- KnowledgePanel.tsx
- ReviewOverview.tsx
- uuid
- course_program.py
- BackButton
- appConfirm
- react
- CourseApp.tsx
- worker.py
- backup.py
- LearningPanel.tsx
- sqlalchemy
- tests_learning.py
- EmployeesPanel.tsx
- auth.py
- ArticleImageViewer
- compilerOptions
- media_watch.py
- @playwright/test
- Path
- alembic
- compilerOptions
- directory.py
- RevisionPanel.tsx
- package.json
- sqlalchemy_dialects
- GoogleBlock.tsx
- auth.py
- bitrix-entry
- server.py
- employees.py
- MobileOnboarding.tsx
- ReviewPanel.tsx
- check_project_map.py
- rtm_proxy
- google_oauth_setup.py
- test_thumbnail_falls_back_to_player_metadata
- test_thumbnail_is_served_from_app_for_an_authorized_reader
- test_thumbnail_prefers_fresh_video_metadata
- ArticleRevision
- 0030_assignment_history_snapshot.py
- TestDefinition
- update-from-main.sh
- prepare_mobile_onboarding.py
- sqlalchemy_dialects_postgresql
- vite
- update-from-main.sh

## God Nodes (most connected - your core abstractions)
1. `Employee` - 230 edges
2. `Article` - 105 edges
3. `AssignmentCampaign` - 97 edges
4. `Assignment` - 76 edges
5. `TestDefinition` - 63 edges
6. `KnowledgeFolder` - 60 edges
7. `Course` - 58 edges
8. `FolderArticle` - 57 edges
9. `BrowserSession` - 54 edges
10. `ArticleRevision` - 53 edges

## Surprising Connections (you probably didn't know these)
- `correction_state()` --uses--> `AnswerReview`  [INFERRED]
  backend/app/tests_learning.py → backend/app/models.py
- `correction_state()` --uses--> `AnswerSubmission`  [INFERRED]
  backend/app/tests_learning.py → backend/app/models.py
- `campaign_target_title()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_assignment()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_campaign()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py

## Import Cycles
- None detected.

## Communities (55 total, 14 thin omitted)

### Community 0 - "models.py"
Cohesion: 0.05
Nodes (107): main(), course_detail(), health(), ready(), rutube_embed_url(), AnswerReview, AnswerSubmission, ArticleRevision (+99 more)

### Community 1 - "knowledge.py"
Cohesion: 0.07
Nodes (103): me(), apply(), classify_rows(), main(), _color(), _link(), preview(), read_catalog() (+95 more)

### Community 2 - "sqlalchemy"
Cohesion: 0.06
Nodes (40): block_text(), content_text(), credentials_ready(), css_color(), document_blocks(), tabs(), GoogleReadError, list_marker() (+32 more)

### Community 3 - "google_reader.py"
Cohesion: 0.11
Nodes (31): clone_item_content(), clone_test_content(), activate_course(), ActivateCourse, copy_item(), CopyItem, create_course_article(), edit_course_article() (+23 more)

### Community 4 - "media.py"
Cohesion: 0.05
Nodes (46): dependencies, lucide-react@^1.91.0, react@^19.3.1, @tiptap/core@^3.35.0, @tiptap/extension-highlight@^3.35.0, @tiptap/extension-table@^3.35.0, @tiptap/extension-task-item@^3.35.0, @tiptap/extension-task-list@^3.35.0 (+38 more)

### Community 5 - "campaigns.py"
Cohesion: 0.12
Nodes (35): add_campaign_recipients(), AddRecipients, audit_assignment(), campaign_data(), campaign_delivery(), campaign_draft(), person_data(), campaign_preview() (+27 more)

### Community 6 - "KnowledgePanel"
Cohesion: 0.08
Nodes (47): api(), DepartmentAccessPreview(), EmployeeAvatar(), Folder, GrantSelect(), KnowledgePanel(), beginBulk(), beginCopy() (+39 more)

### Community 7 - "KnowledgePanel.tsx"
Cohesion: 0.05
Nodes (42): DateTimeField(), commitDate(), displayDate(), parseDate(), Assignment, AssignmentPage, Attempt, CampaignRow (+34 more)

### Community 8 - "ReviewOverview.tsx"
Cohesion: 0.14
Nodes (15): _cached_rutube_thumbnail(), can_read_asset(), media_in_body(), media_info(), media_thumbnail(), main(), probe_video_duration(), references_asset() (+7 more)

### Community 9 - "uuid"
Cohesion: 0.05
Nodes (47): build, depends_on, environment, volumes, condition, environment, healthcheck, image (+39 more)

### Community 10 - "course_program.py"
Cohesion: 0.09
Nodes (38): appAlert(), appConfirm(), appPrompt(), Dialog(), DialogKind, openDialog(), Assignment, assignmentStatus (+30 more)

### Community 11 - "BackButton"
Cohesion: 0.11
Nodes (17): BackButton(), CourseArticleEditor, CoursePreview, CourseArticleEditor(), Course, CoursePreview(), Item, PreviewTest (+9 more)

### Community 12 - "appConfirm"
Cohesion: 0.10
Nodes (21): LearningPanel, Assignment, CompletedTest(), CompletionNote(), CourseDetail, Detail, LearningItem, LearningPanel() (+13 more)

### Community 13 - "react"
Cohesion: 0.12
Nodes (17): react-dom@^19.3.1, TestEditor, GlassSelect(), Props, Option, Question, Test, TestEditor() (+9 more)

### Community 14 - "CourseApp.tsx"
Cohesion: 0.06
Nodes (30): Campaign, Course, CourseApp(), addArticle(), addSection(), addTest(), copyCourse(), copyItem() (+22 more)

### Community 15 - "worker.py"
Cohesion: 0.13
Nodes (19): Avatar(), Department, Detail, EmployeesPanel(), Event, eventLabels, EventList(), Filter() (+11 more)

### Community 16 - "backup.py"
Cohesion: 0.22
Nodes (8): capture_launch_auth(), install(), launch(), logout(), open_app(), saved_install(), call(), token_scopes()

### Community 17 - "LearningPanel.tsx"
Cohesion: 0.15
Nodes (15): BitrixExpiredToken, configured(), deliver(), DeliveryError, refresh_auth(), rest_call(), saved_auth(), claim_job() (+7 more)

### Community 18 - "sqlalchemy"
Cohesion: 0.06
Nodes (14): upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade() (+6 more)

### Community 19 - "tests_learning.py"
Cohesion: 0.11
Nodes (34): acknowledge_item(), acknowledge_revision(), acknowledge_standalone_article(), complete_optional_course(), detail(), mark_item_complete(), own_assignment(), record_material_open() (+26 more)

### Community 20 - "EmployeesPanel.tsx"
Cohesion: 0.13
Nodes (17): Answers, AttemptAnswers(), Question, ReviewPanel, Action, Attempt, attemptNames, confirmationNames (+9 more)

### Community 21 - "auth.py"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 22 - "ArticleImageViewer"
Cohesion: 0.43
Nodes (6): ArticleImageViewer(), bounded(), onTouchMove(), setZoom(), clamp(), Point

### Community 23 - "compilerOptions"
Cohesion: 0.37
Nodes (6): command(), compose(), create(), digest(), main(), verify()

### Community 24 - "media_watch.py"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 25 - "@playwright/test"
Cohesion: 0.14
Nodes (11): sync_directory_job(), directory_page(), list_departments(), list_users(), bitrix_photo_url(), sync_directory(), sync_structure(), test_directory_page_identifies_expired_token_in_success_or_error_response() (+3 more)

### Community 27 - "alembic"
Cohesion: 0.08
Nodes (3): upgrade(), upgrade(), upgrade()

### Community 28 - "compilerOptions"
Cohesion: 0.15
Nodes (9): articleText(), CopyMaterialDialog(), CourseItem, CourseSummary, MaterialPreview, Props, read(), SourceCourse (+1 more)

### Community 29 - "directory.py"
Cohesion: 0.20
Nodes (13): Block, DocumentOutline(), DocumentTable(), GoogleBlock(), GoogleDocumentImage(), LiveDocument, Paragraph, paragraphContent() (+5 more)

### Community 30 - "RevisionPanel.tsx"
Cohesion: 0.13
Nodes (14): command, env_file, image, networks, ports, restart, volumes, name (+6 more)

### Community 31 - "package.json"
Cohesion: 0.05
Nodes (29): devDependencies, oxlint@^1.90.0, @playwright/test@^1.65.1, @types/node@^24.19.2, @types/react@^19.3.0, @types/react-dom@^19.3.0, typescript@~7.0.2, vite@^8.3.6 (+21 more)

### Community 32 - "sqlalchemy_dialects"
Cohesion: 0.07
Nodes (9): upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade() (+1 more)

### Community 33 - "GoogleBlock.tsx"
Cohesion: 0.21
Nodes (3): fields(), Handler, rest()

### Community 34 - "auth.py"
Cohesion: 0.18
Nodes (6): current_employee(), get_db(), source_ids(), require_role(), dependency(), test_project_map_requires_admin_role_and_serves_both_views()

### Community 35 - "bitrix-entry"
Cohesion: 0.17
Nodes (11): name, networks, rtm_proxy, external, name, services, web, image (+3 more)

### Community 36 - "server.py"
Cohesion: 0.20
Nodes (6): MobileOnboarding, MobileOnboarding(), route, Section, Step, steps

### Community 37 - "employees.py"
Cohesion: 0.24
Nodes (10): change_role(), employee_data(), employee_detail(), employee_insights(), grant_directory(), list_departments(), list_employees(), _period_start() (+2 more)

### Community 38 - "MobileOnboarding.tsx"
Cohesion: 0.22
Nodes (3): main(), snapshot(), main()

### Community 39 - "ReviewPanel.tsx"
Cohesion: 0.19
Nodes (9): ReviewPanel, call(), Question, QuestionReview(), QueueRow, Review, ReviewPanel(), complete() (+1 more)

### Community 40 - "check_project_map.py"
Cohesion: 0.25
Nodes (7): networks, networks, rtm_proxy, external, name, services, frontend

### Community 41 - "rtm_proxy"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

## Knowledge Gaps
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Employee` connect `knowledge.py` to `models.py`, `sqlalchemy`, `google_reader.py`, `campaigns.py`, `ReviewOverview.tsx`, `backup.py`, `LearningPanel.tsx`, `tests_learning.py`, `@playwright/test`, `auth.py`, `employees.py`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Are the 149 inferred relationships involving `Employee` (e.g. with `current_employee()` and `me()`) actually correct?**
  _`Employee` has 149 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05241206030150754 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `media.py`, `KnowledgePanel.tsx`, `course_program.py`, `BackButton`, `appConfirm`, `CourseApp.tsx`, `worker.py`, `EmployeesPanel.tsx`, `ArticleImageViewer`, `compilerOptions`, `directory.py`, `package.json`, `server.py`, `ReviewPanel.tsx`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Are the 61 inferred relationships involving `Article` (e.g. with `campaign_target_title()` and `create_assignment()`) actually correct?**
  _`Article` has 61 INFERRED edges - model-reasoned connections that need verification._
- **Should `knowledge.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06774001192605844 - nodes in this community are weakly interconnected._
- **Why does `CourseApp()` connect `CourseApp.tsx` to `media.py`, `course_program.py`, `BackButton`, `appConfirm`, `react`, `worker.py`, `compilerOptions`, `server.py`, `ReviewPanel.tsx`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._