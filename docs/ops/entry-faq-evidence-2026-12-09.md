# Entry-level FAQ evidence corrections — December 9, 2026

Claude independently identified three problems in the existing national entry-level pages. Codex confirmed the generator used a general role name in their FAQ, `areaFacts`' five-listing pay threshold, and unconditional plural experience wording. The checked-in ML entry FAQ currently publishes a range based on five listings. These are scope/evidence defects, not evidence of changed search rankings.

This source-only patch:

- Labels entry-level/new-grad counts and pay as such for national, hub and state entry pages, using the existing filtered non-internship rows.
- Reuses `salaryStats` with its default minimum of eight same-unit pay samples. Below that minimum, a visible FAQ says there is not enough listed pay to show a range. Hourly/yearly samples and internships cannot combine to reach the threshold.
- Uses singular/plural wording for both experience-evidence counts. Visible FAQ and FAQPage are generated from the same model.

Validation: `npm run test:seo-priority` passed 42 tests, including fixture generation, sample sizes 5/7/8, mixed pay units, internship exclusion and exact FAQ/schema parity. `cd react; npm run build` passed, verifying 16 pages/assets (existing docx buffer warning). No new React code in this patch; the separate outage PR's full React suite passed 258 tests. No complete root-suite pass is claimed.

No generated public files or live counts were refreshed in this branch; no provider/database calls, indexing requests, deployments, schedules or production writes. After review and release approval, regenerate the existing pages with the normal generator against a fresh read-only catalogue snapshot, including the three national entry role pages, then verify their FAQ/schema output. Until that release, the current public copy remains unchanged. No JobPosting markup, new pages, guessed numbers or salary conversions are introduced.
