# Approved SEO release — December 10, 2026 (America/New_York)

Franklin approved publishing PRs #67 and #68 after the dated SEO status check.
Reviewed against main `53ade139`; combined source and regenerated artifacts passed
the checks below. This is a targeted release, not a new landing-page campaign.

## Content and data

- #67 labels national entry-level FAQ counts/pay as entry-level and new-grad.
  Entry-page salary ranges require eight usable listings in the same pay unit;
  internships cannot be used to reach that minimum. Visible FAQ and FAQPage use
  the same model. Singular experience evidence reads correctly.
- #68 changes homepage sitemap lastmod from November 9 to December 4, supported
  by the existing crawlable-content commit `823e59cb`. The latest deployed home
  content matches that seeded digest after ignoring unrelated script/style
  bundles. Rebuilding at a later clock date alone preserves December 4.
- The existing `--only-priority` generator refreshed all eight selected pages
  from the anonymous, read-only public catalogue. No ingestion/provider search,
  database write, private user data or paid research was involved. Snapshot labels
  use the generator's UTC date, **December 11**, during the December 10 ET evening.
- Five HTML files actually changed; the other three selected pages retained
  their substantive-content dates. Sitemap URL membership is unchanged at 1,185.
  No page was removed, merged, newly noindexed or given JobPosting markup.

| Changed public page | Reason |
|---|---|
| `/jobs/entry-level/data-analyst/` | Entry-scoped FAQ and current evidence |
| `/jobs/entry-level/software-engineer/` | Entry-scoped FAQ and current evidence |
| `/jobs/entry-level/machine-learning-engineer/` | Entry-scoped FAQ; insufficient listed pay stated explicitly |
| `/jobs/registered-nurse/pennsylvania/` | Current read-only catalogue snapshot |
| `/salaries/machine-learning-engineer/` | Current read-only listed-pay snapshot |

The unchanged selected pages are `/salaries/data-analyst/`,
`/jobs/entry-level/software-engineer/virginia/` and
`/jobs/entry-level/business-analyst/virginia/`. Their files are not rewritten just
to change the date. Nonselected generated pages are untouched by this release;
the corrected generator applies to future normal full refreshes.

## Validation

- `npm.cmd run test:seo-priority`: **44 passed**, including generated artifacts,
  5/7/8-listing thresholds, mixed pay units, internships, visible/schema parity,
  focused search links and homepage content-only freshness.
- `node --test tests/job-seo.mjs tests/indexnow.mjs`: **14 passed**.
- `node scripts/seo-audit.mjs --root . --output ../seo-release-67-68-candidate-2026-12-10`:
  **1,185 pages, untruncated; zero sitemap/manifest mismatches**. No critical
  structural findings. Review heuristics remain: eight title-length, four
  little-crawler-content and one description-length warning; these are not
  indexing diagnoses.
- Latest root homepage digest matches the December 4 seed; a simulated later
  clock date leaves the stored date unchanged.
- No React source or exported application bundle changed, so the plan release
  and its existing 299-test React validation are preserved. No new full-root
  suite or actual Google ranking/indexing result is claimed here.

Release/deployment hashes, live verification and screenshots are recorded in the
release PR comments after publication. Private audit JSON remains outside the
published repository root.

## Refresh investigation

The workflow is active on the default `main` branch. Its existing schedule is
`45 13 * * *` (08:45 ET in December). #68 only adds the homepage freshness test
to that workflow; it does not alter the schedule.

The latest returned scheduled run was `48473304762`, created December 10 at
04:37 UTC (**December 9, 23:37 ET**), and succeeded through generation, audit,
publication and the existing changed-URL IndexNow step. Its log reports 1,309 job
HTML files, 1,185 sitemap URLs and 557 IndexNow submissions accepted with HTTP 200.
Acceptance does not establish indexing. No December 10 ET scheduled run or failed
run was returned in the subsequent workflow API check.

The cause of the missing invocation is **unconfirmed**, not a proven generator
failure. GitHub documents that scheduled events can be delayed or dropped under
load; that is a possible explanation, not evidence of what happened here.
[GitHub schedule-event documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

This release provides a bounded manual refresh of the eight priority pages.
It does not change cron, disable/re-enable workflows, perform a broad rebuild,
mass-request indexing or claim the daily trigger has been repaired. Verify the
next scheduled invocation before marking the recurring cadence reliable.

Fresh GSC clicks/impressions/indexed counts remain unknown in this check. The
manual-only GSC collector has no recorded runs; it is a separate setup dependency.
Existing source budgets, partner URLs and the January 4, 2027 Jobg8 release remain
unchanged. No emails, social posts, keys or migrations are part of this SEO release.
