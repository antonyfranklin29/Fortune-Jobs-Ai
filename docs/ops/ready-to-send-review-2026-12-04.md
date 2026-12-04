# Ready to send application documents review

December 4, 2026. Codex refreshed PR #23 against main `668efd65`. This is branch-only preparation. No production function, database, secret, schedule, root release bundle or live account was changed.

## Changes in this refresh

- Resolved the November-to-December conflicts while retaining current privacy disclosures, account protections, search UI and AI cost-limit behavior.
- Kept the cover-letter task, local Copy/Word downloads, saved-job document persistence and tracker reopening from the original PR.
- Updated new user-facing copy to use “resume”.
- Rechecked the active account after the asynchronous profile/draft lookup, so an account switch cannot combine the previous account's contact details with a later request. Added tests for this lookup race and for discarding an AI answer that finishes after an account switch.
- Updated the fictional browser fixture to open the current mobile job-detail sheet before checking its AI tools. Refreshed desktop/phone screenshots. Both documents download, Copy includes the supplied identity/education, and tracker reopening makes no extra AI request.

## Verification actually performed

| Command or check | Result |
| --- | --- |
| `npm.cmd test` in `react/` | 40 files, **217 passed**, zero failures |
| `npm.cmd run build` in `react/` | Passed; **16 pages** and their local assets verified |
| Deno `test --allow-env --allow-read --import-map=tests/deno/import_map.json tests/ai-assist.ts` | **19 passed**, with fake Auth/database/provider responses; no network permission |
| `node --test tests/application-materials.mjs` | Passed in disposable PGlite; owner access, cross-user denial, per-kind merge, older-write rejection and account-deletion cascade |
| `node tests/ready-to-send-browser.mjs` with the existing local Playwright installation and preview on `127.0.0.1:8891` | Passed; all remote requests intercepted; no email, real AI request or Apply navigation |
| Full root suite, serial on main `668efd65` | **316 passed / 31 failed** |
| Same root suite, serial on this branch | **317 passed / the same 31 failure names**; zero additional failures |

The exact serial root command is the package's `scripts.test` file list passed to `node --test --test-concurrency=1`. Initial parallel attempts were stopped after heavy local resource use and are not treated as validation results. Root dependencies were installed from the existing lockfile with `npm.cmd ci --ignore-scripts` before the serial comparison. The 31 failures are the current observed baseline, rather than the older brief's count of 32.

The extra Word library is in a separate ~336 kB chunk (~97 kB gzip) and the browser fixture proves it is not loaded until Download is selected. Build emits an existing `docx` optional-buffer externalization warning; the real browser export succeeds. No dependency upgrade was made in response to npm's existing development-dependency audit notice.

Desktop and phone UI screenshots were visually inspected. Fresh Word pagination rendering was not available on this host: the bundled `render_docx.py` reports missing LibreOffice, and the native Word launch did not open a window. Do not describe fresh Word layout QA as passed. The original fictional sample files from the earlier PR are retained unchanged; automated OOXML checks verify contents, explicit missing-data placeholders, no tables/multiple columns, and exclusion of unsupported-claim notes. A final Word/LibreOffice visual review remains a release check.

## Review artifacts

- `docs/screenshots/ready-to-send.png`
- `docs/screenshots/ready-to-send-mobile.png`
- Existing `docs/samples/tailored-resume.docx` and `docs/samples/cover-letter.docx`
- Pending SQL: `migrations/pending/20261118_saved_job_materials.sql`

All samples are fictional. No resume, contact detail or credential from a real user is included.

## Release after Franklin approves

1. Review the pending SQL against the currently deployed definitions; apply it once, after the existing live migration chain. Do not replay historical migrations. It adds the cover-letter usage task and owner-scoped saved materials.
2. Deploy the reviewed `ai-assist` task update without changing keys or daily allowances. Keep candidate shortlisting disabled.
3. Export the validated React build to the published root through the normal reviewed release process. Building `react/dist` alone does not publish the feature.
4. Validate signed-in generation/save/reopen/download with an authorized test account, including normal cancellation/account deletion retention behavior in an isolated fixture. Real AI calls and emails were not part of this refresh.

Do not merge or deploy this branch solely because its tests pass. The production SQL/function/client release remains a separate approval.

## Approved release December 4

Franklin subsequently approved the updates in chat. The SQL was applied once through the authenticated Supabase CLI, after read-only confirmation that the materials column and RPC did not exist and saved-job RLS/owner guards were active. Follow-up checks confirm the column, RPC and cover-letter usage constraint exist; the RPC is an invoker with a fixed empty search path; anonymous execution and owner changes are denied.

`ai-assist` was deployed as **version 19**, active, with application authentication retained (`verify_jwt=false`, the existing function policy). Public-origin OPTIONS returns **204**; an unauthenticated cover-letter POST returns **401** “Sign in to use AI features.” No Anthropic call or email is made by these checks. Daily limits, secrets and candidate shortlisting were not changed.

The approved validated React build is exported to the published root with existing hashed assets retained. This entry records release preparation and backend verification; the PR release comment records the eventual website deployment and public checks. Native Word preview remains unavailable on this host; the fictional samples and unchanged document builder have the earlier PR's Word review plus current OOXML/browser export coverage.
