# Additional tech roles — current-main review

Updated PR #22 against main `44bd2f32`. Keep all 39 current roles in their existing order and append the 11 requested roles. The taxonomy now contains 50 roles. Existing role patterns and title priority remain unchanged; the IT feed accepts the additional roles without changing request limits or schedules.

Generated configurations now agree across job-ingest, ats-ingest, usajobs-ingest and jobg8-ingest. The pending SQL seeds the same roles and uses the same classifier. It has not been applied. This branch is not deployed.

## Read-only rematch check

Command: `node scripts/check-role-rematches.mjs BASELINE_CONFIG_FROM_MAIN.json`

At **2026-12-05 05:17:19 UTC**, scanned **30,492 open catalogue rows** through the public read-only API, selecting only id, job_title and canonical_role. **0** currently stored jobs match a new role; **0** previously classified titles change classification. This expansion allows future imports to accept previously rejected titles; it does not manufacture additional existing jobs or fill coverage buckets by relabeling them.

The baseline was `git show origin/main:config/job-roles.json` at `44bd2f32`.

## Validation

- `node --test tests/job-role-taxonomy.mjs tests/job-ingest.mjs`: **42 passed, 0 failed**. Includes realistic aliases, false-positive rejection, old-role precedence, four generated configurations, and pending SQL/classifier parity in isolated PGlite.
- Root package test file list run with `node --test --test-concurrency=1`: **333 passed, 31 failed**. The suite is not green; existing legacy HTML/Make assertions remain. Do not describe this as all tests passing.
- `git diff --check`: clean.

Before activation, review the migration and deploy the matching worker configurations together. No extra provider calls were used for validation.
