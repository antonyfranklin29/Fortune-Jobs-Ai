# SEO maintenance and homepage freshness — December 9, 2026 ET

Base: `8cc96bbd`. No production settings, database, crons, robots rules, partner links or release flags changed. Jobg8 remains planned for January 4, 2027.

## Confirmed defect and fix

The live homepage sitemap entry still says November 9. Its current crawler-visible content fingerprint first appears in commit `823e59cb1307a877178ee62dc4f07e2520017313` dated December 4; later homepage releases changed asset references. Seed the existing freshness manifest with that verified content/date, and update only the homepage's sitemap date to December 4.

The full existing job-page generator now fingerprints homepage crawlable copy and metadata. The next real copy, visible FAQ, canonical or link change advances its date; unchanged content and unrelated script/style asset hashes preserve it. The selective eight-page refresh remains selective. No publication or IndexNow request was run for this branch.

## Evidence and limitations

Read-only checks extracted at approximately 23:25–23:29 ET on December 9 (04:25–04:29 UTC December 10):

| Check | Result |
|---|---|
| Latest main local artifact audit | 1,169 sitemap URLs/pages, untruncated; no HTTP, broken-link, orphan, canonical, robots, sitemap-noindex, invalid JSON-LD or FAQ-visible-copy errors reported |
| Candidate artifact audit | Same scope; 1,665 content fingerprints; zero sitemap/manifest date mismatches |
| Heuristic warnings | Six title lengths, four low raw-word-count pages, one description length; these alone do not establish defects |
| Eight public samples | All HTTP 200, one H1, self canonical; seven indexable samples clear of noindex/robots blocks |
| Thin sample `/jobs/accountant/dallas-tx/` | Already noindex and absent from the current sitemap; do not request its indexing |
| Three latest listed job-page refresh runs | Success; latest returned run `48194971423`, December 9 00:19 UTC / December 8 19:19 ET; this does not prove a later daily run executed |
| Existing GSC collector | Dispatch-only workflow; API listed no runs. Collector readiness/credentials remain a private setup dependency |
| Existing fixes | PR #66 search outage handling and PR #67 entry-level FAQ evidence remain open with successful checks; not duplicated here |

Public samples: `/`, `/jobs/`, `/salaries/machine-learning-engineer/`, `/jobs/entry-level/machine-learning-engineer/`, `/jobs/business-analyst/arizona/`, `/jobs/accountant/dallas-tx/`, `/jobs/entry-level/software-engineer/virginia/`, `/jobs/entry-level/business-analyst/virginia/`.

These are raw-HTML and structural observations, not Google indexed-page counts, working-feature guarantees or proof of ranking improvement. Query-driven search and Apply URLs were not fetched. Private Search Console observations remain in the private operating log.

## Recommended operating cadence

| Frequency | Work | Existing mechanism / release boundary |
|---|---|---|
| Daily | Review generator failures, catalogue-read failures and audit artifacts; refresh generated job pages/sitemap when real content changes | Existing `job-seo-refresh.yml`, configured 13:45 UTC (08:45 EST); no additional schedule created |
| After approved releases | Check affected public HTML, canonical, visible FAQ parity and useful search links; notify IndexNow only of changed indexable URLs | Existing changed-URL notifier; a notification is not indexing confirmation |
| Weekly | Review finalized GSC page/query clicks and impressions, GA4 organic visits and measured search/signup/save outcomes; inspect a small set of useful unindexed pages | Dashboard now; reuse `seo-gsc.yml` after private owner setup is verified, not a second collector |
| Weekly | Improve one small evidence-selected batch; distinguish intended noindex from accidental exclusion | Keep existing priority pages and PRs; no mass removal/canonicalization |
| Monthly | Compare equal completed 28-day windows and returning-user/signup/Pro results, noting release dates | No paid tools; absent measurements stay unknown |

Do not resubmit unchanged URLs daily, change dates merely because time passed, or call impressions visits. Google controls indexing; repeated requests do not speed it up. See [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).

## Validation

- `node --test tests/seo-home-freshness.mjs tests/seo-audit.mjs tests/seo-demand-build.mjs tests/job-seo.mjs tests/indexnow.mjs`: 25 passed, zero failed.
- `npm.cmd run test:seo-priority`: 41 passed, zero failed, including the new homepage tests and a mocked full-generator integration.
- `node scripts/seo-audit.mjs --root . --output ../growth-pilots-1209/seo-candidate-audit`: 1,169 pages, untruncated; zero sitemap/manifest mismatches.
- No React source changed; no React build or full root suite was claimed. Public output is unchanged until the branch is reviewed and released.

Next: Claude reviews this small date-maintenance fix alongside the already-reviewed #66/#67 release queue. Franklin's laptop checklist retains private GSC collector setup; no service-account JSON or tokens belong in chat or this repository.
