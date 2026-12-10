# Live Search availability — December 9, 2026

## Confirmed problem and change

Live Search discarded catalogue and endpoint failures as empty arrays. The WhatJobs adapter also discarded HTTP errors, and its shared endpoint handler caught provider exceptions with HTTP 200. These paths could tell a visitor there were no jobs even when a source was unavailable.

The branch distinguishes complete, partial and unavailable results. Healthy source results remain visible; incomplete searches never use the genuine-empty message. Recovery offers an explicit Retry live search and a Quick Match link retaining the role, location and valid work-authorization filter. Each source has a 12-second deadline and caller cancellation; obsolete completions cannot replace current results. There are no automatic new partner requests or retries.

The WhatJobs adapter now rejects HTTP errors and malformed provider data. The shared handler uses a generic HTTP 503 for provider/configuration errors and 429 for exhausted admission/burst limits, without provider messages, keys or visitor data. Existing bot suppression remains unchanged. Apply URLs, attribution, sources, result limits, rate-limit thresholds and the January 4, 2027 Jobg8 release gate are unchanged.

## Verification

- `cd react; npm test -- --reporter=dot`: 42 files, 258 tests passed.
- `cd react; npm run build`: passed, 16 built pages and local assets verified. Existing docx/browser-buffer warning remains.
- `node --test tests/whatjobs-search.mjs tests/jooble-search.mjs tests/partner-protection.mjs`: 15 tests passed, including safe error responses, true zero matches, admission limits and existing database protections in an isolated PGlite fixture.
- Additional `tests/careerjet-search.mjs` run: 4 passed, 1 known stale burst-limit assertion failed (expects 6 calls/minute; main already uses 30 calls/10 minutes). Careerjet remains disabled; no limits changed to satisfy this assertion.
- New mocked component coverage: genuine empty, total outage, partial with/without jobs, explicit recovery, stale completion/unmount, H-1B readiness, and recent-view subscription settlement after unmount. Mocked transport coverage includes HTTP/network/malformed responses, hung source timeout and caller cancellation. No provider searches, emails, payments, credentials or production writes were used.
- Independent code/lifecycle review found a detached subscription-cancellation rejection during development; it was corrected and covered before final validation.

## Read-only SEO retention check

Public HTML fetched at 2026-12-09 23:59 UTC (6:59 PM ET), all eight released priority pages: ML salary; entry-level ML; Pennsylvania registered nurse; entry-level software engineer; data analyst salary; entry-level data analyst; Virginia entry-level software engineer; Virginia entry-level business analyst. All returned HTTP 200, one H1, self-referencing canonical, FAQPage and search links, no noindex and no JobPosting markup. This is structural retention evidence, not a Google indexing, ranking, visit or signup measurement. Current post-release performance remains unknown until a comparable reporting window is available.

## Release boundary and next action

Code and review only. No merge, deployment, database migration, schedule, secret, email or public-post changes were made. The WhatJobs function must eventually be deployed alongside the reviewed website build for upstream error classification to be effective; a frontend-only release cannot distinguish errors still disguised as HTTP 200 by the old server. Shared handler status changes also affect functions importing it if/when those functions are separately deployed. Claude independently reviews before any applicable production release approval is used. Local mock validation does not prove the entire website is bug-free.
