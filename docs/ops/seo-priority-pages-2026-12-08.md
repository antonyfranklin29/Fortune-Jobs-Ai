# Eight priority SEO pages — December 8, 2026

Base: `35e7fd51`. Scope is the eight-page shortlist in the December 7 SEO plan,
not another batch of new landing pages. Public anonymous catalogue reads only.
No ingestion/provider calls, paid research, database writes, source-budget changes,
credentials, robots edits, migrations, mass noindex or JobPosting markup.

## Evidence and changes

The December 7 dashboard review used GSC Web, November 8–December 5. Impressions
are search-result appearances, not visits or people. The two Virginia pages had
one click each; the other six had impressions but no recorded clicks in that window.
That evidence prioritizes useful pages; it does not prove a ranking defect.

| Page | Observed impressions | Current public snapshot |
|---|---:|---|
| ML Engineer listed salary | 158 | 117 usable yearly pay listings; middle-half listed midpoints $156,847–$240,000 |
| Entry-level ML Engineer | 61 | 10 non-internship jobs; 13 internships separately labelled |
| Registered Nurse, Pennsylvania | 55 | 157 open distinct listings |
| Entry-level Software Engineer | 50 | 152 non-internship jobs; 106 internships separately labelled |
| Entry-level Data Analyst | 43 | 95 non-internship jobs; 64 internships separately labelled |
| Data Analyst listed salary | 40 | 419 usable yearly pay listings; middle-half listed midpoints $71,248–$121,475 |
| Entry-level Software Engineer, Virginia | 10 | 8 non-internship jobs; insufficient usable pay for a range |
| Entry-level Business Analyst, Virginia | 6 | 9 non-internship jobs; insufficient usable pay for a range |

Snapshot date is December 8. Exact extracted answer blocks and extraction time
are in `seo-priority-evidence-2026-12-08.json`. Counts refer to the portal catalogue,
not every market vacancy. Eligibility uses `closed_at is null`, country `us`,
valid unexpired application links, role/state slicing, application-URL deduplication
and explicit entry evidence. Salary methodology remains `salaryStats`: at least
eight same-unit listed midpoints, linear 25th/50th/75th percentiles, no mixing
hourly and annual pay. Internships are excluded from entry counts and editorial facts.

## Shared findings

| Problem | Evidence | User impact | Fix | Owner | Verification |
|---|---|---|---|---|---|
| Entry pages lacked a role/state/level-preserving search CTA | Existing generated Virginia page linked to generic Find jobs/all-levels pages | Visitor had to recreate the search | Scoped CTAs preserve role, region and entry filter; explain recent-search/snapshot differences | Codex | URL behavior tests; desktop/mobile Virginia preview |
| Six of the eight pages lacked selected-page editorial guidance | Existing 15-page editorial set contained only two of this shortlist | Limited help interpreting ML, nursing and junior-role results | Eight distinct, concise guidance blocks and existing-destination related links | Codex | Six editorial tests; independent source review |
| Snapshot/search scope differences were not explained | Existing entry snapshots dated December 4 include open postings outside Quick Match's recent window | Search and landing totals could differ without a clear explanation | Read-only refresh of exactly eight pages; explicit dated-snapshot/recent-search wording | Codex | Eight artifact checks, schema parity, exactly eight fingerprints changed |
| Partial refresh could link an eligible page not actually generated | Independent review of the new selective path | Future broken internal navigation | Intersect planned destinations with existing files plus the selected eight | Codex | Regression excludes a newly eligible nonselected destination; re-review clear |

## Rebuild and checks

`node scripts/build-job-seo.mjs --only-priority` reuses the existing planners and
renderers. It verifies all eight still meet evidence thresholds and already exist
in the sitemap before writing; otherwise it stops without retirement/pruning.
Unselected HTML, sitemap entries and freshness records remain untouched. The
normal full rebuild remains available and continues to use the improved templates.

- `npm run test:seo-priority`: **36 passed, 0 failed** (fixtures/local artifacts).
- Targeted generator failure test: missing selected-page coverage preserves prior
  sitemap, fingerprints and HTML. Existing full-generator fixture test still passes.
- All eight raw HTML pages: one H1, self canonical, visible FAQ/FAQPage parity,
  BreadcrumbList, no JobPosting or new noindex. Existing internal destinations checked.
- Local Chrome check: Virginia entry page at desktop and 390×844; ML salary at
  390×844. No body horizontal overflow; focused CTA visible/readable. No signup,
  account write, purchase, email or partner Apply click performed.
- End-to-end local exported React check against the public read-only catalogue:
  Virginia entry CTA returned two recent junior Software Engineer roles in
  Gainesville/Richmond; Pennsylvania nursing CTA returned four relevant PA roles.
  The CTA uses the UI value `Entry level` so the dropdown also displays the active
  filter. Search totals deliberately differ from the older-open catalogue snapshot.
- Claude queried the nursing company count concern; a focused anonymous recheck
  at 21:57 UTC confirmed 157 total, including 139 BAYADA, 12 Veterans Health
  Administration, four Vitality Hospice and one each of two other advertised
  companies. The company insight is computed from those same rows; it was not stale.
- Content-date behavior tests preserve lastmod for clock-only changes. Exactly
  eight current fingerprints changed; no unrelated entries were removed.
- No React application code changed in this PR; a new React build is not claimed.
  PR #60 separately fixes the visible experience/work-mode filters and has its own CI.

## Review and remaining limits

Independent Codex review found the partial-refresh issue above; the fix and its
regression were re-reviewed without blockers. Claude received the task directly
in the existing product chat and reviewed PRs #58/#59 without blockers, requesting
CI confirmation and removal of a tautological test. That test was removed; focused
SQL tests passed 21/21. New secret-free PR validation workflows are being added.
Do not describe this as Claude approval of the new eight-page PR until it is reviewed.

Remaining: confirm hosted checks/release output, then measure comparable complete
GSC windows after release. Catalogue-open does not independently prove every
external application still accepts candidates; full account/billing and source-link
QA are separate work. Genuine/returning users and conversion improvements remain
unknown. Jobg8 public release remains January 4, 2027. No ranking gain is promised.
