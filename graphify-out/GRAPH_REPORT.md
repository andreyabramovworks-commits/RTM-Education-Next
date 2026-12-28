# Graph Report - RTM-Education-Next  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1487 nodes · 5003 edges · 54 communities (45 shown, 9 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 755 edges (avg confidence: 0.95)
- Token cost: 0 input · 0 output

## Graph Freshness
- Source snapshot SHA-256: `22ee4e7091c3a94e070a1968b12075495f1d2a7ab8c97c9f84017514ee96f044`
- Run `python scripts/check_project_map.py` to verify current source files.

## Community Hubs (Navigation)
- models.py
- knowledge.py
- sqlalchemy
- google_reader.py
- SettingsPanel.tsx
- campaigns.py
- KnowledgePanel
- ReviewOverview.tsx
- media_watch.py
- uuid
- course_program.py
- RevisionPanel.tsx
- appConfirm
- TestEditor
- CourseApp
- worker.py
- backup.py
- worker.py
- Employee
- ArticleImageViewer
- ReviewAssignment.tsx
- auth.py
- ArticleView
- compilerOptions
- media_watch.py
- @playwright/test
- test_bitrix_integration.py
- employees.py
- compilerOptions
- GoogleBlock.tsx
- RevisionPanel.tsx
- @playwright/test
- sqlalchemy
- GoogleBlock.tsx
- media.py
- bitrix-entry
- MobileOnboarding.tsx
- courses.py
- settings.py
- check_project_map.py
- rtm_proxy
- package.json
- tests_authoring.py
- test_catalog_import.py
- ArticleRevision
- test_media_reference_query.py
- TestDefinition
- test_identity.py
- health
- update-from-main.sh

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
- `campaign_target_title()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_assignment()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `create_campaign()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `ensure_revision_assignable()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py
- `sync_new_employee_assignments()` --uses--> `ArticleRevision`  [INFERRED]
  backend/app/campaigns.py → backend/app/models.py

## Import Cycles
- None detected.

## Communities (54 total, 9 thin omitted)

### Community 0 - "models.py"
Cohesion: 0.07
Nodes (91): main(), acknowledge_item(), acknowledge_revision(), acknowledge_standalone_article(), complete_optional_course(), course_detail(), detail(), mark_item_complete() (+83 more)

### Community 1 - "knowledge.py"
Cohesion: 0.07
Nodes (92): apply(), classify_rows(), main(), _color(), _link(), preview(), read_catalog(), _value() (+84 more)

### Community 2 - "sqlalchemy"
Cohesion: 0.06
Nodes (40): block_text(), content_text(), css_color(), document_blocks(), tabs(), GoogleReadError, list_marker(), named_style_map() (+32 more)

### Community 3 - "google_reader.py"
Cohesion: 0.22
Nodes (19): activate_course(), ActivateCourse, copy_item(), CopyItem, create_course_article(), edit_course_article(), edit_item_requirement(), EditArticle (+11 more)

### Community 4 - "SettingsPanel.tsx"
Cohesion: 0.29
Nodes (4): SettingsPanel, mapTopics, SettingsPanel(), Status

### Community 5 - "campaigns.py"
Cohesion: 0.12
Nodes (35): add_campaign_recipients(), AddRecipients, audit_assignment(), campaign_data(), campaign_delivery(), campaign_draft(), person_data(), campaign_preview() (+27 more)

### Community 6 - "KnowledgePanel"
Cohesion: 0.08
Nodes (46): api(), DepartmentAccessPreview(), EmployeeAvatar(), Folder, GrantSelect(), KnowledgePanel(), beginBulk(), beginCopy() (+38 more)

### Community 7 - "ReviewOverview.tsx"
Cohesion: 0.05
Nodes (43): DateTimeField(), commitDate(), displayDate(), parseDate(), GlassSelect(), Assignment, AssignmentPage, Attempt (+35 more)

### Community 8 - "media_watch.py"
Cohesion: 0.08
Nodes (26): main(), probe_video_duration(), assignment_bodies(), context(), covered_percent(), covered_seconds(), merge_range(), require_watched_videos() (+18 more)

### Community 9 - "uuid"
Cohesion: 0.05
Nodes (47): build, depends_on, environment, volumes, condition, environment, healthcheck, image (+39 more)

### Community 10 - "course_program.py"
Cohesion: 0.09
Nodes (37): appAlert(), appConfirm(), appPrompt(), Dialog(), DialogKind, openDialog(), Assignment, assignmentStatus (+29 more)

### Community 11 - "RevisionPanel.tsx"
Cohesion: 0.11
Nodes (17): Campaign, ArticleView(), addFile(), addGoogleDocument(), addRutube(), insertBlock(), insertSelectedGoogle(), RevisionPanel (+9 more)

### Community 12 - "appConfirm"
Cohesion: 0.09
Nodes (26): LearningPanel, ProfilePanel, LearnerLoading(), Assignment, CompletedTest(), CompletionNote(), CourseDetail, Detail (+18 more)

### Community 13 - "TestEditor"
Cohesion: 0.33
Nodes (8): TestEditor(), back(), copyQuestion(), moveQuestion(), update(), updateOption(), updateQuestion(), TestImageInput()

### Community 14 - "CourseApp"
Cohesion: 0.10
Nodes (14): CourseApp(), addArticle(), addSection(), addTest(), copyCourse(), copyItem(), create(), dropProgram() (+6 more)

### Community 15 - "worker.py"
Cohesion: 0.13
Nodes (19): Avatar(), Department, Detail, EmployeesPanel(), Event, eventLabels, EventList(), Filter() (+11 more)

### Community 16 - "backup.py"
Cohesion: 0.21
Nodes (10): capture_launch_auth(), current_employee(), install(), launch(), logout(), me(), open_app(), saved_install() (+2 more)

### Community 17 - "worker.py"
Cohesion: 0.17
Nodes (16): BitrixExpiredToken, configured(), deliver(), DeliveryError, refresh_auth(), rest_call(), saved_auth(), OutboxJob (+8 more)

### Community 18 - "Employee"
Cohesion: 0.17
Nodes (23): BrowserSession, Department, Employee, KnowledgeGrant, RoleChangeAudit, test_assignment_freezes_identity_and_title_when_created(), test_course_activation_campaign_launch_and_individual_visibility(), test_course_roles_and_version_conflict() (+15 more)

### Community 19 - "ArticleImageViewer"
Cohesion: 0.19
Nodes (10): react-dom@^19.3.1, ArticleImageViewer(), bounded(), onTouchMove(), setZoom(), clamp(), Point, Props (+2 more)

### Community 20 - "ReviewAssignment.tsx"
Cohesion: 0.13
Nodes (17): Answers, AttemptAnswers(), Question, ReviewPanel, Action, Attempt, attemptNames, confirmationNames (+9 more)

### Community 21 - "auth.py"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 22 - "ArticleView"
Cohesion: 0.09
Nodes (23): BackButton(), Campaign, Course, CourseArticleEditor, CourseItem, CoursePreview, rank, roleNames (+15 more)

### Community 23 - "compilerOptions"
Cohesion: 0.22
Nodes (7): main(), command(), compose(), create(), digest(), main(), verify()

### Community 24 - "media_watch.py"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 25 - "@playwright/test"
Cohesion: 0.14
Nodes (10): sync_directory_job(), directory_page(), list_departments(), list_users(), bitrix_photo_url(), sync_directory(), sync_structure(), test_directory_page_identifies_expired_token_in_success_or_error_response() (+2 more)

### Community 26 - "test_bitrix_integration.py"
Cohesion: 0.22
Nodes (3): test_developer_launch_can_upgrade_stale_installation_scope(), test_install_and_launch_verify_portal_and_create_server_session(), test_token_refresh_persists_newly_granted_scope()

### Community 27 - "employees.py"
Cohesion: 0.22
Nodes (8): change_role(), employee_insights(), grant_directory(), list_departments(), list_employees(), _period_start(), RoleChange, search_recipients()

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
Cohesion: 0.04
Nodes (29): upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade(), upgrade() (+21 more)

### Community 33 - "GoogleBlock.tsx"
Cohesion: 0.21
Nodes (3): fields(), Handler, rest()

### Community 34 - "media.py"
Cohesion: 0.08
Nodes (17): get_db(), _cached_rutube_thumbnail(), media_in_body(), media_info(), media_thumbnail(), register_rutube(), rutube_embed_url(), rutube_thumbnail() (+9 more)

### Community 35 - "bitrix-entry"
Cohesion: 0.17
Nodes (11): name, networks, rtm_proxy, external, name, services, web, image (+3 more)

### Community 36 - "MobileOnboarding.tsx"
Cohesion: 0.20
Nodes (6): MobileOnboarding, MobileOnboarding(), route, Section, Step, steps

### Community 37 - "courses.py"
Cohesion: 0.15
Nodes (14): clone_item_content(), clone_test_content(), add_section(), copy_course(), course_data(), create_course(), edit_course(), EditCourse (+6 more)

### Community 38 - "settings.py"
Cohesion: 0.32
Nodes (3): credentials_ready(), project_map(), status()

### Community 40 - "check_project_map.py"
Cohesion: 0.25
Nodes (7): networks, networks, rtm_proxy, external, name, services, frontend

### Community 41 - "rtm_proxy"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 42 - "package.json"
Cohesion: 0.04
Nodes (56): dependencies, lucide-react@^1.91.0, react@^19.3.1, @tiptap/core@^3.35.0, @tiptap/extension-highlight@^3.35.0, @tiptap/extension-table@^3.35.0, @tiptap/extension-task-item@^3.35.0, @tiptap/extension-task-list@^3.35.0 (+48 more)

### Community 44 - "tests_authoring.py"
Cohesion: 0.25
Nodes (8): create_course_test(), edit_test(), EditTest, get_test(), NewTest, OptionIn, QuestionIn, test_data()

### Community 45 - "test_catalog_import.py"
Cohesion: 0.53
Nodes (5): cell(), row(), test_catalog_hierarchy_google_links_and_skipped_rows(), test_catalog_rejects_non_https_values_and_orphans(), test_import_preview_permission_confirmation_and_idempotency()

### Community 47 - "test_media_reference_query.py"
Cohesion: 0.22
Nodes (4): references_asset(), upgrade(), upgrade(), test_nested_media_reference_query_matches_only_the_requested_asset()

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Employee` connect `Employee` to `models.py`, `knowledge.py`, `sqlalchemy`, `google_reader.py`, `campaigns.py`, `media_watch.py`, `backup.py`, `worker.py`, `@playwright/test`, `test_bitrix_integration.py`, `employees.py`, `media.py`, `courses.py`, `settings.py`, `tests_authoring.py`, `test_catalog_import.py`, `test_identity.py`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Are the 149 inferred relationships involving `Employee` (e.g. with `current_employee()` and `me()`) actually correct?**
  _`Employee` has 149 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06992563032831489 - nodes in this community are weakly interconnected._
- **Why does `react` connect `ArticleImageViewer` to `SettingsPanel.tsx`, `ReviewOverview.tsx`, `course_program.py`, `RevisionPanel.tsx`, `appConfirm`, `worker.py`, `ReviewAssignment.tsx`, `ArticleView`, `compilerOptions`, `GoogleBlock.tsx`, `MobileOnboarding.tsx`, `package.json`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Are the 61 inferred relationships involving `Article` (e.g. with `campaign_target_title()` and `create_assignment()`) actually correct?**
  _`Article` has 61 INFERRED edges - model-reasoned connections that need verification._
- **Should `knowledge.py` be split into smaller, more focused modules?**
  _Cohesion score 0.07029177718832891 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `appConfirm` to `SettingsPanel.tsx`, `ReviewOverview.tsx`, `course_program.py`, `RevisionPanel.tsx`, `worker.py`, `ArticleImageViewer`, `ReviewAssignment.tsx`, `ArticleView`, `GoogleBlock.tsx`, `MobileOnboarding.tsx`, `package.json`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._