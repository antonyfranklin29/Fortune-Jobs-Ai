# Shareable job details — December 10, 2026

Base: `8ba26596` on `codex/job-deep-links-1210`. Source changes only; no merge, deployed assets, production writes, migrations, credentials, cron or provider-budget changes.

## Behavior

- Clicking a job card, selecting the first job on another result page, or using the previous/next arrows pushes a source-qualified URL. Example shape (illustrative IDs): `/results.html?jobId=123&source=greenhouse&q=Software+Engineer`.
- The existing catalogue projection now retains `id` and `expires_at`. Catalogue direct loads use the exact database primary key and source, with anonymous RLS and closed/expiry filters. A job outside the normal search's first page is still displayed. No provider lookup is added for stored Adzuna, Greenhouse, Lever, USAJOBS or other catalogue jobs.
- Phone direct loads open the detail drawer. Browser Back/Forward restores the selected route; the drawer's Back button clears the job identity and returns to the list. Sorting keeps the selected identity instead of accidentally changing its job.
- Copy link is beside Save job in the detail's top action bar. It copies the job URL and announces success. Denied clipboard access exposes a selectable link. Shared links exclude resume/session identifiers, unknown query parameters and raw Apply URLs. Identity comes first so the existing length-bounded login return URL retains it.
- Closed, expired or absent catalogue jobs show “This job posting has expired or is no longer available,” retain active alternatives, and offer a search with the role/location context. Invalid links have a separate notice. Network errors, malformed responses and stalled lookups have a retry state, not an expiry claim.

## Live-only partner limitation

The live APIs currently expose public Apply URLs rather than persisted catalogue IDs. Their shared identity is a deterministic opaque fingerprint of that exact URL, qualified by source. The original search is rerun through the existing normal search path, once, and the requested result can be found beyond the free displayed slice (up to the same 20 results already returned by WhatJobs). Search results still retain their normal plan limit; only the directly requested job is added to the view.

There is no arbitrary outbound URL fetch, new provider endpoint, persistent partner-job storage, extra provider call, or change to WhatJobs/Adzuna tracking destinations. A provider may rotate its URL or stop returning a still-active posting; that cannot be proved expired. Hence the honest “expired **or no longer available**” notice rather than a definitive expiry claim. Jooble's live provider is not enabled by this change.

The existing January 4, 2027 Jobg8 release and database visibility rules are unchanged. Share links cannot bypass RLS. These query-driven result URLs retain the existing results-page noindex policy; no JobPosting markup was added.

## Validation and release review

- Focused React tests: 66 passed in eight files (identity/source pairs, no private context leakage, clipboard denial, direct catalogue lookup, expiry and network distinction, mobile drawer, history selection, stale async results, live result outside the normal slice, and stalled-lookup timeouts).
- Full React suite before the final malformed-response guard: 275 passed in 44 files. Final-head hosted CI must verify the complete suite and build before release.
- Final local `npm.cmd run build` verified 16 pages and their local assets. Existing `docx`/`buffer` browser externalization warning remains; no new dependency was added.
- Read-only production evidence: the existing anonymous catalogue returned HTTP 200 with numeric Adzuna IDs. Only public ID/source/title fields were read; no Apply destination or paid provider was requested.
- A browser preview was attempted but browser control timed out, then stopped because the current browser URL could not be verified safely. No desktop/mobile visual acceptance check or screenshot is claimed. Phone routing behavior is covered by React integration tests.
- An early test command accidentally ran the repository-root suite without local root dependencies and failed, including missing PGlite. No root-suite pass is claimed; the changed code is covered by the React suites above.

The open outage-handling PR #66 touches `ResultsPage.jsx` and `liveSearch.js` too. Reconcile those changes in review before release; this PR's strict live-error mode applies only to new direct-link loads, not a duplicate general outage redesign. No public switch or release approval is implied by this document.

## Approved release

Franklin explicitly approved deployment. Exported the validated build: nine changed root HTML files and nine new hashed assets; existing asset files are retained. No database, Edge Function, credential, cron, source-budget or Jobg8 release changes. The release uses the same application source tested by 276 hosted React tests and the 16-page build. Browser visual acceptance remains unclaimed as recorded above.
