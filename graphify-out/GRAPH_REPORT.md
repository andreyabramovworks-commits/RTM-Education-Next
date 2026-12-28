# Graph Report - RTM-Education-Next  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1489 nodes · 5007 edges · 71 communities (45 shown, 26 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 755 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Graph Freshness
- Source snapshot SHA-256: `f31168596a3b5fbe0fe2fe0f4a0724d6ae65b599198376d800ddb2215eb84e39`
- Run `python scripts/check_project_map.py` to verify current source files.

## Community Hubs (Navigation)
- article_body
- knowledge.py
- sqlalchemy
- google_reader.py
- KnowledgePanel.tsx
- campaigns.py
- KnowledgePanel
- ReviewOverview.tsx
- sqlalchemy_dialects
- uuid
- course_program.py
- react
- appConfirm
- TestEditor.tsx
- CourseApp.tsx
- worker.py
- backup.py
- worker.py
- Employee
- tests_learning.py
- ReviewAssignment.tsx
- auth.py
- ArticleView
- compilerOptions
- media_watch.py
- @playwright/test
- Path
- MediaBlock
- compilerOptions
- GoogleBlock.tsx
- RevisionPanel.tsx
- @playwright/test
- sqlalchemy
- GoogleBlock.tsx
- media.py
- bitrix-entry
- MobileOnboarding.tsx
- __init__.py
- ArticleImageViewer
- GlassSelect
- check_project_map.py
- rtm_proxy
- package.json
- pathlib
- scripts
- reject_cross_origin_mutations
- ReviewPanel.tsx
- test_media_reference_query.py
- TestDefinition
- body
- health
- 0001_identity.py
- 0002_courses.py
- 0004_role_audit.py
- 0007_progress.py
- 0008_tests.py
- 0009_review.py
- 0012_assignment_actions.py
- 0013_media.py
- 0016_test_question_images.py
- 0017_test_corrections_rewards.py
- 0021_media_watch_progress.py
- 0023_knowledge_trash.py
- 0025_knowledge_folder_order.py
- 0027_revision_test_drafts.py
- 0029_knowledge_workflow_status.py
- 0034_department_head.py
- update-from-main.sh
- alembic

## God Nodes (most connected - your core abstractions)
1. `Employee` - 230 edges
2. `Article` - 105 edges
3. `AssignmentCampaign` - 97 edges
4. `Assignment` - 76 edges
5. `TestDefinition` - 63 edges
6. `KnowledgeFolder` - 61 edges
7. `Course` - 58 edges
8. `FolderArticle` - 57 edges
9. `BrowserSession` - 54 edges
10. `ArticleRevision` - 53 edges

## Surprising Connections (you probably didn't know these)
- `test_import_preview_permission_confirmation_and_idempotency()` --uses--> `CatalogImportRun`  [INFERRED]
  backend/tests/test_catalog_import.py → backend/app/models.py
- `create_campaign()` --uses--> `FolderArticle`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `restart_my_onboarding()` --uses--> `FolderArticle`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `employee_detail()` --uses--> `FolderArticle`  [INFERRED]
  backend/app/employees.py → backend/app/models.py
- `can_read_asset()` --uses--> `FolderArticle`  [INFERRED]
  backend/app/media.py → backend/app/models.py

## Import Cycles
- None detected.

## Communities (71 total, 26 thin omitted)

### Community 0 - "article_body"
Cohesion: 0.53
Nodes (6): article_body(), h(), image(), p(), revision_body(), text()

### Community 1 - "knowledge.py"
Cohesion: 0.06
Nodes (93): apply(), classify_rows(), main(), _color(), _link(), preview(), read_catalog(), _value() (+85 more)

### Community 2 - "sqlalchemy"
Cohesion: 0.06
Nodes (40): block_text(), content_text(), css_color(), document_blocks(), tabs(), GoogleReadError, list_marker(), named_style_map() (+32 more)

### Community 3 - "google_reader.py"
Cohesion: 0.21
Nodes (19): activate_course(), ActivateCourse, copy_item(), CopyItem, create_course_article(), edit_course_article(), edit_item_requirement(), EditArticle (+11 more)

### Community 4 - "KnowledgePanel.tsx"
Cohesion: 0.11
Nodes (16): articleImageNode, BulkAction, BulkPreview, Catalog, CopyPreview, Department, DepartmentAccessPreview(), EmployeeAvatar() (+8 more)

### Community 5 - "campaigns.py"
Cohesion: 0.11
Nodes (35): add_campaign_recipients(), AddRecipients, audit_assignment(), campaign_data(), campaign_delivery(), campaign_draft(), person_data(), campaign_preview() (+27 more)

### Community 6 - "KnowledgePanel"
Cohesion: 0.09
Nodes (44): api(), Folder, GrantSelect(), KnowledgePanel(), beginBulk(), beginCopy(), beginTrash(), bulkDialog() (+36 more)

### Community 7 - "ReviewOverview.tsx"
Cohesion: 0.05
Nodes (42): DateTimeField(), commitDate(), displayDate(), parseDate(), Assignment, AssignmentPage, Attempt, CampaignRow (+34 more)

### Community 8 - "sqlalchemy_dialects"
Cohesion: 0.12
Nodes (5): upgrade(), upgrade(), upgrade(), upgrade(), upgrade()

### Community 9 - "uuid"
Cohesion: 0.05
Nodes (47): build, depends_on, environment, volumes, condition, environment, healthcheck, image (+39 more)

### Community 10 - "course_program.py"
Cohesion: 0.08
Nodes (39): appAlert(), appConfirm(), appPrompt(), Dialog(), DialogKind, openDialog(), Assignment, assignmentStatus (+31 more)

### Community 11 - "react"
Cohesion: 0.19
Nodes (10): react@^19.3.1, @tiptap/core@^3.35.0, @tiptap/react@^3.35.0, VideoPlayer(), MediaInfo, WatchStatus, useVideoOrientation(), react (+2 more)

### Community 12 - "appConfirm"
Cohesion: 0.10
Nodes (21): LearningPanel, Assignment, CompletedTest(), CompletionNote(), CourseDetail, Detail, LearningItem, LearningPanel() (+13 more)

### Community 13 - "TestEditor.tsx"
Cohesion: 0.20
Nodes (12): TestEditor, Option, Question, Test, TestEditor(), back(), copyQuestion(), moveQuestion() (+4 more)

### Community 14 - "CourseApp.tsx"
Cohesion: 0.06
Nodes (31): Campaign, Course, CourseApp(), addArticle(), addSection(), addTest(), copyCourse(), copyItem() (+23 more)

### Community 15 - "worker.py"
Cohesion: 0.13
Nodes (19): Avatar(), Department, Detail, EmployeesPanel(), Event, eventLabels, EventList(), Filter() (+11 more)

### Community 16 - "backup.py"
Cohesion: 0.20
Nodes (10): capture_launch_auth(), current_employee(), install(), launch(), logout(), me(), open_app(), saved_install() (+2 more)

### Community 17 - "worker.py"
Cohesion: 0.17
Nodes (16): configured(), deliver(), DeliveryError, refresh_auth(), rest_call(), saved_auth(), credentials_ready(), OutboxJob (+8 more)

### Community 18 - "Employee"
Cohesion: 0.05
Nodes (123): clone_item_content(), clone_test_content(), add_section(), copy_course(), course_data(), create_course(), edit_course(), EditCourse (+115 more)

### Community 19 - "tests_learning.py"
Cohesion: 0.09
Nodes (35): acknowledge_item(), acknowledge_revision(), acknowledge_standalone_article(), complete_optional_course(), detail(), mark_item_complete(), own_assignment(), record_material_open() (+27 more)

### Community 20 - "ReviewAssignment.tsx"
Cohesion: 0.13
Nodes (17): Answers, AttemptAnswers(), Question, ReviewPanel, Action, Attempt, attemptNames, confirmationNames (+9 more)

### Community 21 - "auth.py"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 22 - "ArticleView"
Cohesion: 0.10
Nodes (19): BackButton(), CourseArticleEditor, CoursePreview, CourseArticleEditor(), Course, CoursePreview(), Item, PreviewTest (+11 more)

### Community 23 - "compilerOptions"
Cohesion: 0.37
Nodes (6): command(), compose(), create(), digest(), main(), verify()

### Community 24 - "media_watch.py"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 25 - "@playwright/test"
Cohesion: 0.13
Nodes (13): sync_directory_job(), BitrixExpiredToken, directory_page(), list_departments(), list_users(), bitrix_photo_url(), sync_directory(), sync_structure() (+5 more)

### Community 27 - "MediaBlock"
Cohesion: 0.22
Nodes (4): AudioPlayer(), MediaBlock(), fullscreenVideo(), rotateVideo()

### Community 28 - "compilerOptions"
Cohesion: 0.15
Nodes (9): articleText(), CopyMaterialDialog(), CourseItem, CourseSummary, MaterialPreview, Props, read(), SourceCourse (+1 more)

### Community 29 - "GoogleBlock.tsx"
Cohesion: 0.20
Nodes (13): Block, DocumentOutline(), DocumentTable(), GoogleBlock(), GoogleDocumentImage(), LiveDocument, Paragraph, paragraphContent() (+5 more)

### Community 30 - "RevisionPanel.tsx"
Cohesion: 0.13
Nodes (14): command, env_file, image, networks, ports, restart, volumes, name (+6 more)

### Community 31 - "@playwright/test"
Cohesion: 0.06
Nodes (19): devDependencies, oxlint@^1.90.0, @playwright/test@^1.65.1, @types/node@^24.19.2, @types/react@^19.3.0, @types/react-dom@^19.3.0, typescript@~7.0.2, vite@^8.3.6 (+11 more)

### Community 32 - "sqlalchemy"
Cohesion: 0.12
Nodes (7): upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade()

### Community 33 - "GoogleBlock.tsx"
Cohesion: 0.21
Nodes (3): fields(), Handler, rest()

### Community 34 - "media.py"
Cohesion: 0.08
Nodes (19): _cached_rutube_thumbnail(), can_read_asset(), media_in_body(), media_info(), media_thumbnail(), references_asset(), register_rutube(), rutube_embed_url() (+11 more)

### Community 35 - "bitrix-entry"
Cohesion: 0.17
Nodes (11): name, networks, rtm_proxy, external, name, services, web, image (+3 more)

### Community 36 - "MobileOnboarding.tsx"
Cohesion: 0.17
Nodes (8): MobileOnboarding, DesktopOnboarding(), desktopSteps, MobileOnboarding(), route, Section, Step, steps

### Community 38 - "ArticleImageViewer"
Cohesion: 0.43
Nodes (6): ArticleImageViewer(), bounded(), onTouchMove(), setZoom(), clamp(), Point

### Community 39 - "GlassSelect"
Cohesion: 0.33
Nodes (4): react-dom@^19.3.1, GlassSelect(), Props, react-dom

### Community 40 - "check_project_map.py"
Cohesion: 0.25
Nodes (7): networks, networks, rtm_proxy, external, name, services, frontend

### Community 41 - "rtm_proxy"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 42 - "package.json"
Cohesion: 0.13
Nodes (21): dependencies, lucide-react@^1.91.0, @tiptap/extension-highlight@^3.35.0, @tiptap/extension-table@^3.35.0, @tiptap/extension-task-item@^3.35.0, @tiptap/extension-task-list@^3.35.0, @tiptap/extension-text-align@^3.35.0, @tiptap/extension-text-style@^3.35.0 (+13 more)

### Community 43 - "pathlib"
Cohesion: 0.13
Nodes (6): main(), probe_video_duration(), main(), main(), snapshot(), main()

### Community 44 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test:e2e

### Community 46 - "ReviewPanel.tsx"
Cohesion: 0.19
Nodes (9): ReviewPanel, call(), Question, QuestionReview(), QueueRow, Review, ReviewPanel(), complete() (+1 more)

### Community 50 - "body"
Cohesion: 0.60
Nodes (6): body(), bullet(), heading(), paragraph(), table(), text()

## Knowledge Gaps
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Employee` connect `Employee` to `knowledge.py`, `sqlalchemy`, `google_reader.py`, `campaigns.py`, `backup.py`, `worker.py`, `tests_learning.py`, `@playwright/test`, `media.py`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Are the 149 inferred relationships involving `Employee` (e.g. with `current_employee()` and `me()`) actually correct?**
  _`Employee` has 149 INFERRED edges - model-reasoned connections that need verification._
- **Should `knowledge.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06374040272345358 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `KnowledgePanel.tsx`, `ReviewOverview.tsx`, `course_program.py`, `appConfirm`, `TestEditor.tsx`, `CourseApp.tsx`, `worker.py`, `ReviewAssignment.tsx`, `ArticleView`, `compilerOptions`, `GoogleBlock.tsx`, `MobileOnboarding.tsx`, `ArticleImageViewer`, `GlassSelect`, `package.json`, `ReviewPanel.tsx`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Are the 61 inferred relationships involving `Article` (e.g. with `campaign_target_title()` and `create_assignment()`) actually correct?**
  _`Article` has 61 INFERRED edges - model-reasoned connections that need verification._
- **Should `sqlalchemy` be split into smaller, more focused modules?**
  _Cohesion score 0.06398809523809523 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `appConfirm` to `KnowledgePanel.tsx`, `ReviewOverview.tsx`, `course_program.py`, `react`, `TestEditor.tsx`, `CourseApp.tsx`, `worker.py`, `ReviewAssignment.tsx`, `ArticleView`, `GoogleBlock.tsx`, `MobileOnboarding.tsx`, `ArticleImageViewer`, `GlassSelect`, `package.json`, `ReviewPanel.tsx`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._