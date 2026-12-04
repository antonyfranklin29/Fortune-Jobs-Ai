# Top-page answer blocks — December 4, 2026

Branch-only preparation; no publishing, database writes, secret changes, scheduled jobs or Search Console changes.

## Live evidence

Read-only anonymous REST reads from Supabase project `hqgakkcxcyspqhnlnscv`, captured at **2026-12-04 16:02:27 UTC**. The exact REST filters, selected columns, raw counts and pay percentiles are recorded in [the evidence JSON](top-answer-data-2026-12-04.json). Reads use keyset pagination (`order=id.asc`, `limit=1000`, then `id=gt.<last id>`); the public anonymous key comes from the existing public config, not a new credential.

SQL equivalent of the count filters (documentation only; not executed as a migration):

```sql
select count(*) from pre_scraped_jobs
where closed_at is null and country = 'us'; -- 29466

select canonical_role, state_code, count(*)
from pre_scraped_jobs
where closed_at is null and country = 'us'
  and ((canonical_role = 'business-analyst' and state_code in ('AL', 'VA'))
    or (canonical_role = 'software-engineer' and state_code = 'VA'))
group by canonical_role, state_code;
-- business-analyst AL: 63; business-analyst VA: 128; software-engineer VA: 236

select count(*) from pre_scraped_jobs
where closed_at is null and country = 'us' and canonical_role = 'accountant'; -- 98
```

Selected pages retain the existing public visibility and URL deduplication rules in `jobs/catalogue.mjs` and `jobs/demand.mjs`. Entry-level counts additionally use `entryEvidence()` from `jobs/levels.mjs`: explicit early-career titles, 0–2 years or no experience required; senior titles and internships excluded. A raw role/state total is **not** an entry-level total.

| Page | Displayed jobs | Annual pay p25–p75 | Usable annual listings |
| --- | ---: | --- | ---: |
| `/` | 29,466 | $48,880–$142,000 | 7,045 |
| `/jobs/entry-level/business-analyst/virginia/` | 9 | Not enough listed pay | Below 8 |
| `/jobs/entry-level/software-engineer/virginia/` | 8 | Not enough listed pay | Below 8 |
| `/jobs/business-analyst/alabama/` | 63 | $82,000–$115,430 | 13 |
| `/jobs/accountant/` | 98 | $94,719–$142,349 | 39 |

The Software Engineer entry-level page also lists two internships separately; its answer counts only eight non-internship jobs. The homepage count follows the requested `closed_at IS NULL AND country='us'` definition and is labelled a catalogue snapshot, not an estimate of all U.S. vacancies.

Pay is computed by the existing `salaryStats(rows, role)` in `jobs/demand.mjs`: explicit USD midpoint per listing, interpolated p25/p50/p75, minimum eight usable listings of the same unit, no annualization or currency conversion. Homepage pay spans roles and excludes unnamed advertisers and Jobg8-as-employer records using `advertiserName()`. Raw percentile values and medians are in the evidence JSON; displayed amounts use the existing `payRange()` rounding. Pay is not an expected offer or salary survey.

## Implementation and refresh

- `jobs/top-answers.mjs` applies the stricter answer/FAQ only to the four scoped job URLs. The regular job-page builder uses it, so subsequent catalogue rebuilds retain the improvement. Other page patterns, including the Texas reference, are unchanged.
- `react/src/seeker/homeFaq.js` remains the homepage FAQ source of truth. Both React and `react/scripts/seo.cjs` consume it. The answer appears immediately after the same H1 in the hydrated view and static HTML.
- `node scripts/refresh-top-answers.mjs` explicitly refreshes the five local snapshots using public read-only database calls; it never publishes. It stops if an entry-level page no longer meets the existing eligibility threshold. No workflow or cron is added. To refresh the homepage snapshot again, run this command, then `node react/scripts/seo.cjs` and the React build.
- The four static job pages are regenerated in this PR. The root homepage's published bundle is deliberately left to the normal reviewed React release/export process; `react/index.html` and the source are updated, and `react/dist/index.html` is checked by the build. Do not copy the entire build or publish before review.
- Six visible homepage FAQs and five on each scoped job page have matching FAQPage JSON-LD. No JobPosting markup, personal names, tax identifiers or testimonials are added. WhatJobs link handling is untouched.

## Validation

Commands run from repository root unless noted:

```text
node scripts/refresh-top-answers.mjs
node react/scripts/seo.cjs
node --test tests/top-answer-blocks.mjs tests/geo-job-pages.mjs tests/seo-demand.mjs tests/seo-demand-build.mjs tests/seo-editorial.mjs tests/job-seo.mjs
cd react
npm test
npm run build
```

The SEO tests cover the eight-listing boundary, same-unit pay, internship/senior exclusion, answer length, visible/schema parity, scope isolation and the generator. The React suite covers the homepage answer directly after H1 and the shared FAQ source. Final results are recorded in the PR description.

No open data questions. Counts are dated snapshots; they will change as the catalogue changes. Review and the normal React release/export are still required before visitors see the homepage changes.

## Approved release preparation

Franklin approved PR #48 on December 4. The verified React homepage has now been exported to the repository root with its three new hashed JavaScript assets. Existing assets are retained for cached pages. No other root application entry, robots file, workflow, service setting or database data is changed. GitHub React checks passed on the source commit (run 47372350043). Deployment and public-page verification are tracked in the PR release comment.
