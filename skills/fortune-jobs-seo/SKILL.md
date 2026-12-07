---
name: fortune-jobs-seo
description: Audit and improve Fortune Jobs AI search visibility using its existing generators, public pages and dated first-party evidence. Use for this project's SEO, GEO, indexing, internal links and organic funnel reviews; not general site development or paid keyword research.
---

# Fortune Jobs AI SEO

Start from the current fetched main branch and inspect the working tree. Work in
an isolated branch. Treat old reports as historical evidence, not current state.
Use the user's current release authorization; preparing a PR alone does not
authorize merging, deployment, credential changes, database writes or posting.

## Evidence and measurement

- Record source, extraction time, reporting window and timezone for every metric.
  Use America/New_York calendar days for nightly business reporting. Preserve
  Search Console's own reporting dates and delay; do not force them into ET.
- GSC supplies observed queries/pages, clicks, impressions and indexing snapshots.
  Crawl results do not prove Google indexing, and HTTP 200 does not prove working
  application features. Missing access/data means unknown, never zero.
- Prioritize pages with observed impressions and useful catalogue coverage. Start
  with a small batch; compare equivalent complete reporting windows, annotating
  release dates. Do not promise ranking, signup or AI-citation gains.
- Distinguish accounts from genuine users, signed-in search history from all
  searches, inserted jobs from net catalogue growth, and test traffic from visitors.
  Separate Jobg8 QA staging from public jobs. Current planned release is Jan 4,
  2027; verify the owner's latest direction before any switch.
- Use existing free dashboards and scripts. Do not consume paid research/API
  credits or upload private job/user data to third-party audit services. Batch
  independent reads and stop repeating tests once meaningful checks pass.

## Existing implementation

Resolve these paths from the repository root; inspect before modifying them:

| Need | Existing source |
|---|---|
| Raw HTML and internal-link audit | `scripts/seo-audit.mjs`, `tests/seo-audit.mjs` |
| Role/state/city and demand pages | `scripts/build-job-seo.mjs`, `jobs/demand.mjs`, `jobs/editorial.mjs` |
| Substantive-content sitemap dates | `scripts/seo-freshness.mjs`, `jobs/seo-freshness.json` |
| Homepage crawlable copy/FAQ | `react/src/seeker/homeFaq.js`, `react/scripts/seo.cjs` |
| Dated top-page answers | `scripts/refresh-top-answers.mjs`, `docs/ops/top-answer-blocks-2026-12-04.md` |
| GSC collector and access requirements | `scripts/seo-gsc.mjs`, `docs/ops/seo-gsc-setup.md` |
| Organic funnel | `docs/ops/seo-funnel.md`, `tests/seo-funnel.mjs` |
| Changed-URL notifications | `scripts/indexnow.mjs`, `tests/indexnow.mjs` |

Run the audit to a dated output outside the published root, for example:
`node scripts/seo-audit.mjs --output ../seo-baseline-YYYY-MM-DD`.
Inspect its scope, truncation and individual findings. A count/length heuristic is
not a defect by itself. Live crawling must stay on public same-origin HTML, avoid
Apply/partner URLs and queries, and use bounded requests. Check local candidate
artifacts separately from public evidence.

Do not recreate the collector or change its schedule. Missing GSC credentials or
private tables remain a setup dependency; use the dashboard if available. Never
read, print or commit service-account JSON, API keys or user-level analytics.

## Changes that help users

Fix actual broken links, conflicting canonicals, accidental robots/noindex rules,
missing crawler-visible content and misleading snippets first. Reproduce a
defect before changing it. Preserve partner Apply URLs, especially Adzuna and
WhatJobs, and their required text. Query-string conversion links are not SEO
canonical landing pages.

Improve answer blocks and FAQs with a useful role/place explanation, current
read-only catalogue evidence, honest pay methodology and nearby/related links.
Reuse `salaryStats` and its minimum sample rules. Entry-level counts need actual
entry evidence, not all jobs for a role. Keep visible FAQ and FAQPage data identical.
No word-count padding, invented statistics, fake reviews or keyword stuffing.

Never add JobPosting/Google for Jobs markup. Say "job portal" and "resume".
Never claim all jobs go straight to employers, promise sponsorship or call
Jobg8 an employer. H-1B wording is "filed H-1B LCAs", not "sponsors".
Do not publish personal names, tax identifiers or credentials. No homepage
job-count tiles or counts on share images.

Do not mass-delete/noindex/canonicalize thin pages. List each affected URL,
existing index status if known, distinct content/job evidence and proposed
destination; improve pages with useful demand. Preserve sitemap lastmod when
only the clock changed. Diagnose stale snapshots before refreshing generated
files, and do not interpret unchanged dates as automatically wrong.

## Validate and hand off

Run targeted behavior tests for changed templates/helpers, then the applicable
React tests/build/prerender checks if application output changed. Report exact
commands and results, separating existing failures from regressions. Inspect
generated HTML, canonicals, visible/schema parity and mobile layout as relevant.

Give Claude a compact PR handoff: base commit, URLs changed, evidence, test
results, uncertain items and release boundary. Cross-review its content and
measurement findings against current source before adopting them. Save the
dated decision in `docs/ops/`; keep private dashboard evidence out of public PRs.
Nightly report sections: Users & Pro, Jobs, Website & SEO, Social, Outreach,
Partners, Top 2 actions. Explicitly date anything not independently refreshed.

## Optional external references

Use Google Search Central documentation for current technical guidance and the
official Lighthouse project for performance diagnostics. The MIT-licensed
`AgriciDaniel/claude-seo` modules are candidates for source review, not installed
dependencies. Do not run their installer or inherit broad schema recommendations
without checking this project's rules. Skills improve workflow consistency;
they do not supply proprietary backlink indexes or keyword-volume datasets.
