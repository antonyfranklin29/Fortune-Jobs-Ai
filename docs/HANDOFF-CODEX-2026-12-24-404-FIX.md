# Handoff to Codex — 404 fix + rebase #101 (Dec 24, 2026)

Franklin approved this on Dec 24 ("Approved"). Build it as PRs; **do not merge**. Franklin approves each merge.

## Why
Search Console emailed (Dec 23) a new indexing reason: **Not found (404)** for pages that were in our sitemap. The nightly job-page refresh deletes a generated page when its data drops below the minimum (`prunePages()` in `scripts/build-job-seo.mjs` lines ~338–351, and the `unlink` at ~223 for salary pages). Google read those URLs while they existed and now gets 404s.

Since Nov 20 the refresh deleted 77 generated pages; **51 are still gone** (check: `git log --since=2026-11-20 --diff-filter=D --name-only -- jobs salaries`). These include:
- 13 Registered Nurse salary pages (California, Illinois, Arizona, Connecticut, Maine…). Most were deleted Dec 21–22, right after #104/#105 separated weekly travel pay, which likely left too few annual samples.
- 11 Registered Nurse job pages (Alabama, Connecticut, Phoenix, New York City, DC…).
- Whole hubs: `/jobs/sql-developer/`, `/jobs/customer-service-representative/`, `/salaries/product-manager/`, `/salaries/customer-service-representative/`.
- 5 Cybersecurity Analyst salary pages.

## PR 1 — never delete a published page
- Once a generated page has been published, the refresh keeps the file. When it falls below its threshold, render it as a thin page: `noindex,follow`, a short honest note that there are few current openings or pay samples right now, links to the parent role/state hub and nearby pages, no invented numbers, no total job count, no JobPosting markup.
- Keep thin pages **out of** `sitemap.xml`; put them back automatically when the data recovers (same rule as #100 used for Colorado Data Scientist).
- `prunePages` may still remove pages that were never published or whose role/state no longer exists in the catalogue — but only with an explicit allow-list, and log every removal.
- Tests: a page that drops below threshold stays on disk, is noindex, and is not in the sitemap; it returns to the sitemap when above threshold again.

## PR 2 — restore the 51 pages
- Re-create the 51 deleted pages under the PR 1 rule (indexable if they now meet the threshold, otherwise noindex thin pages). Start with `/salaries/registered-nurse/california/` and the four hubs above.
- Check whether #105's weekly-pay separation should count toward the RN salary threshold (describe, don't silently change the published figures).

## Also
- **#101** (NYC Business Analyst / Pennsylvania Data Analyst) now conflicts with the nightly refresh (`mergeable_state: dirty`). Rebase it on main and re-run the tests.

## Verify (a fix is not done until Search Console confirms it)
1. `npm run test:seo-priority`, root tests (same 32 pre-existing failures only), and the build.
2. After merge: the next nightly refresh deletes 0 pages (`git show --stat` on the refresh commit).
3. Search Console → Pages → "Not found (404)": stops rising within ~1 week; then click **Validate fix** and wait for it to pass. Log dates in `docs/ops/seo-faq-experiments.md` or a new `docs/ops/404-fix-2026-12.md`.

## Rules
No merges or deploys without Franklin's explicit approval; no forced index requests or lastmod bumps; no JobPosting; no total job counts; call it a job portal; never "straight from employers".
