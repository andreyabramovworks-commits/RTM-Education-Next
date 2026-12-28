# Graph Report - RTM-Education-Next  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1476 nodes · 4970 edges · 71 communities (43 shown, 28 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 754 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ec94554e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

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
- environment
- appConfirm
- BackButton
- Employee
- worker.py
- backup.py
- LearningPanel.tsx
- package.json
- CourseApp
- EmployeesPanel.tsx
- auth.py
- ReviewAssignment.tsx
- compilerOptions
- media_watch.py
- @playwright/test
- CourseApp.tsx
- devDependencies
- compilerOptions
- directory.py
- RevisionPanel.tsx
- app.js
- CopyMaterialDialog.tsx
- GoogleBlock.tsx
- main.py
- bitrix-entry
- server.py
- web
- MobileOnboarding.tsx
- ArticleImageViewer
- check_project_map.py
- rtm_proxy
- LearnerLoading
- env.py
- .oxlintrc.json
- ArticleRevision
- TestDefinition
- 0028_draft_test_owner_constraint.py
- update-from-main.sh
- start.ps1
- 0031_audit_indexes.py
- Course
- reviews.py
- AssignmentCampaign
- prepare_mobile_onboarding.py
- settings.py
- Assignment
- sqlalchemy_dialects_postgresql
- SettingsPanel.tsx
- vite
- test_thumbnail_falls_back_to_player_metadata
- 0021_media_watch_progress.py
- test_thumbnail_prefers_fresh_video_metadata
- @tiptap/extension-task-item
- update_project_map.ps1
- 0029_knowledge_workflow_status.py
- 0034_department_head.py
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
- `campaign_target_title()` --uses--> `Article`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_assignment()` --uses--> `Article`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_campaign()` --uses--> `Article`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `restart_my_onboarding()` --uses--> `Article`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `preview()` --uses--> `Article`  [INFERRED]
  backend/app/catalog_import.py → backend/app/models.py

## Import Cycles
- None detected.

## Communities (71 total, 28 thin omitted)

### Community 0 - "models.py"
Cohesion: 0.05
Nodes (130): get_db(), change_role(), employee_data(), employee_detail(), employee_insights(), grant_directory(), list_departments(), list_employees() (+122 more)

### Community 1 - "knowledge.py"
Cohesion: 0.07
Nodes (88): apply(), classify_rows(), main(), _color(), _link(), preview(), read_catalog(), _value() (+80 more)

### Community 2 - "sqlalchemy"
Cohesion: 0.06
Nodes (43): block_text(), content_text(), credentials_ready(), css_color(), document_blocks(), tabs(), GoogleReadError, list_marker() (+35 more)

### Community 3 - "google_reader.py"
Cohesion: 0.07
Nodes (41): clone_item_content(), clone_test_content(), activate_course(), ActivateCourse, copy_item(), CopyItem, create_course_article(), edit_course_article() (+33 more)

### Community 4 - "media.py"
Cohesion: 0.06
Nodes (49): dependencies, lucide-react@^1.91.0, react@^19.3.1, react-dom@^19.3.1, @tiptap/core@^3.35.0, @tiptap/extension-highlight@^3.35.0, @tiptap/extension-table@^3.35.0, @tiptap/extension-task-item@^3.35.0 (+41 more)

### Community 5 - "campaigns.py"
Cohesion: 0.11
Nodes (35): add_campaign_recipients(), AddRecipients, audit_assignment(), campaign_data(), campaign_delivery(), campaign_draft(), person_data(), campaign_preview() (+27 more)

### Community 6 - "KnowledgePanel"
Cohesion: 0.08
Nodes (47): api(), DepartmentAccessPreview(), EmployeeAvatar(), Folder, GrantSelect(), KnowledgePanel(), beginBulk(), beginCopy() (+39 more)

### Community 7 - "KnowledgePanel.tsx"
Cohesion: 0.05
Nodes (40): GlassSelect(), Props, Assignment, AssignmentPage, Attempt, CampaignRow, dateLabel(), Department (+32 more)

### Community 8 - "ReviewOverview.tsx"
Cohesion: 0.08
Nodes (22): _cached_rutube_thumbnail(), can_read_asset(), media_in_body(), media_info(), media_thumbnail(), main(), probe_video_duration(), references_asset() (+14 more)

### Community 9 - "uuid"
Cohesion: 0.05
Nodes (47): build, depends_on, environment, volumes, condition, environment, healthcheck, image (+39 more)

### Community 10 - "course_program.py"
Cohesion: 0.09
Nodes (37): appAlert(), appConfirm(), appPrompt(), Dialog(), DialogKind, openDialog(), Assignment, assignmentStatus (+29 more)

### Community 11 - "environment"
Cohesion: 0.07
Nodes (27): BackButton(), Campaign, Course, CourseArticleEditor, CourseItem, CoursePreview, KnowledgePanel, rank (+19 more)

### Community 12 - "appConfirm"
Cohesion: 0.09
Nodes (26): LearningPanel, ProfilePanel, LearnerLoading(), Assignment, CompletedTest(), CompletionNote(), CourseDetail, Detail (+18 more)

### Community 13 - "BackButton"
Cohesion: 0.10
Nodes (22): Campaign, DateTimeField(), commitDate(), displayDate(), parseDate(), Article, DraftTest, read() (+14 more)

### Community 14 - "Employee"
Cohesion: 0.11
Nodes (13): CourseApp(), addArticle(), addSection(), addTest(), copyCourse(), copyItem(), create(), dropProgram() (+5 more)

### Community 15 - "worker.py"
Cohesion: 0.13
Nodes (19): Avatar(), Department, Detail, EmployeesPanel(), Event, eventLabels, EventList(), Filter() (+11 more)

### Community 16 - "backup.py"
Cohesion: 0.20
Nodes (10): capture_launch_auth(), current_employee(), install(), launch(), logout(), me(), open_app(), saved_install() (+2 more)

### Community 17 - "LearningPanel.tsx"
Cohesion: 0.19
Nodes (11): BitrixExpiredToken, configured(), DeliveryError, OutboxJob, claim_job(), process_job(), recover_interrupted_jobs(), run() (+3 more)

### Community 18 - "package.json"
Cohesion: 0.12
Nodes (7): upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade()

### Community 19 - "CourseApp"
Cohesion: 0.23
Nodes (13): assignment_bodies(), context(), covered_percent(), covered_seconds(), merge_range(), require_watched_videos(), threshold_for_asset(), video_nodes() (+5 more)

### Community 20 - "EmployeesPanel.tsx"
Cohesion: 0.13
Nodes (17): Answers, AttemptAnswers(), Question, ReviewPanel, Action, Attempt, attemptNames, confirmationNames (+9 more)

### Community 21 - "auth.py"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 22 - "ReviewAssignment.tsx"
Cohesion: 0.17
Nodes (12): ArticleImageViewer(), bounded(), onTouchMove(), setZoom(), clamp(), Point, ArticleView(), addFile() (+4 more)

### Community 23 - "compilerOptions"
Cohesion: 0.24
Nodes (7): main(), command(), compose(), create(), digest(), main(), verify()

### Community 24 - "media_watch.py"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 25 - "@playwright/test"
Cohesion: 0.20
Nodes (10): sync_directory_job(), directory_page(), list_departments(), list_users(), bitrix_photo_url(), sync_directory(), sync_structure(), test_directory_photo_accepts_portal_cdn_and_rejects_other_sources() (+2 more)

### Community 26 - "CourseApp.tsx"
Cohesion: 0.14
Nodes (4): test_directory_page_identifies_expired_token_in_success_or_error_response(), test_developer_launch_can_upgrade_stale_installation_scope(), test_install_and_launch_verify_portal_and_create_server_session(), test_token_refresh_persists_newly_granted_scope()

### Community 28 - "compilerOptions"
Cohesion: 0.15
Nodes (9): articleText(), CopyMaterialDialog(), CourseItem, CourseSummary, MaterialPreview, Props, read(), SourceCourse (+1 more)

### Community 29 - "directory.py"
Cohesion: 0.20
Nodes (13): Block, DocumentOutline(), DocumentTable(), GoogleBlock(), GoogleDocumentImage(), LiveDocument, Paragraph, paragraphContent() (+5 more)

### Community 30 - "RevisionPanel.tsx"
Cohesion: 0.13
Nodes (14): command, env_file, image, networks, ports, restart, volumes, name (+6 more)

### Community 31 - "app.js"
Cohesion: 0.15
Nodes (3): body, people, @playwright/test

### Community 32 - "CopyMaterialDialog.tsx"
Cohesion: 0.15
Nodes (4): upgrade(), upgrade(), upgrade(), upgrade()

### Community 33 - "GoogleBlock.tsx"
Cohesion: 0.21
Nodes (3): fields(), Handler, rest()

### Community 34 - "main.py"
Cohesion: 0.17
Nodes (12): devDependencies, oxlint@^1.90.0, @playwright/test@^1.65.1, @types/node@^24.19.2, @types/react@^19.3.0, @types/react-dom@^19.3.0, typescript@~7.0.2, oxlint (+4 more)

### Community 35 - "bitrix-entry"
Cohesion: 0.17
Nodes (11): name, networks, rtm_proxy, external, name, services, web, image (+3 more)

### Community 36 - "server.py"
Cohesion: 0.20
Nodes (6): MobileOnboarding, MobileOnboarding(), route, Section, Step, steps

### Community 37 - "web"
Cohesion: 0.22
Nodes (4): AudioPlayer(), MediaBlock(), fullscreenVideo(), rotateVideo()

### Community 39 - "ArticleImageViewer"
Cohesion: 0.50
Nodes (5): deliver(), refresh_auth(), rest_call(), saved_auth(), fake_deliver()

### Community 40 - "check_project_map.py"
Cohesion: 0.25
Nodes (7): networks, networks, rtm_proxy, external, name, services, frontend

### Community 41 - "rtm_proxy"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 42 - "LearnerLoading"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, preview, test:e2e

### Community 43 - "env.py"
Cohesion: 0.60
Nodes (6): body(), bullet(), heading(), paragraph(), table(), text()

### Community 44 - ".oxlintrc.json"
Cohesion: 0.40
Nodes (4): vite@^8.3.6, @vitejs/plugin-react@^6.1.2, vite, @vitejs/plugin-react

## Knowledge Gaps
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Employee` connect `models.py` to `knowledge.py`, `sqlalchemy`, `google_reader.py`, `campaigns.py`, `ReviewOverview.tsx`, `backup.py`, `LearningPanel.tsx`, `CourseApp`, `@playwright/test`, `CourseApp.tsx`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Are the 149 inferred relationships involving `Employee` (e.g. with `current_employee()` and `me()`) actually correct?**
  _`Employee` has 149 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05101789669842832 - nodes in this community are weakly interconnected._
- **Why does `CourseApp()` connect `Employee` to `media.py`, `course_program.py`, `environment`, `appConfirm`, `worker.py`, `compilerOptions`, `server.py`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Are the 61 inferred relationships involving `Article` (e.g. with `campaign_target_title()` and `create_assignment()`) actually correct?**
  _`Article` has 61 INFERRED edges - model-reasoned connections that need verification._
- **Should `knowledge.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07050628610261638 - nodes in this community are weakly interconnected._
- **Why does `react` connect `media.py` to `KnowledgePanel.tsx`, `course_program.py`, `environment`, `appConfirm`, `BackButton`, `worker.py`, `EmployeesPanel.tsx`, `ReviewAssignment.tsx`, `compilerOptions`, `directory.py`, `server.py`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._