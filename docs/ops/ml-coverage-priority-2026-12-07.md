# Machine Learning Engineer coverage priority

Franklin requested more Machine Learning Engineer jobs on December 7 after GSC
highlighted `/salaries/machine-learning-engineer/`. The recommendation concerns
impressions, not clicks, visits or proof of conversions. This change prioritizes
real vacancies; it does not manufacture a bigger salary sample or promise ranking.

## Read-only baseline, December 7 at 20:20 UTC

```sql
select source, count(*) as open,
       count(*) filter (where posted_at >= now()-interval '30 days') as recent
from public.pre_scraped_jobs
where canonical_role='machine-learning-engineer'
  and country='us' and closed_at is null
group by source;
```

| Source | Stored open rows | Posted within 30 days |
|---|---:|---:|
| Adzuna | 742 | 263 |
| Greenhouse | 57 | 30 |
| Lever | 26 | 16 |
| Ashby | 26 | 16 |
| Breezy | 2 | 1 |
| SmartRecruiters | 1 | 1 |
| Total | 854 | 327 |

These are raw catalogue counts, not unique public search results. The stricter
`ingest_coverage` view, including distinctness and recently seen evidence, reports
86 qualifying state-level listings and **0 of 51** states/DC at 50. Do not call
327 listings coverage-qualified or assume every state has 50 market vacancies.
Recent demand is strongest in NY, CA, VA, IL, MA and TX. Several role/state cells
have not had a targeted attempt since November. The existing scheduler shares
slots across 50 roles, so a focused refresh is justified.

## Prepared allocation, not applied

`migrations/pending/20261207_ml_coverage_priority.sql` adds a bounded ORDER BY
preference to the existing coverage job. It does not create a second scheduler.

- At minute 20 of even UTC hours, prioritize eligible Machine Learning Engineer
  cells in CA, NY, VA, IL, MA, TX, WA, GA, PA, NJ, NC and CO.
- This is up to 12 of the existing 48 coverage slots/day. It replaces ordinary
  selection in those slots; it never adds a call. If no targeted cell is eligible,
  the existing all-role selection continues. The other 36 slots keep normal order.
- Keep the shortage threshold, per-cell next-due check, IT-first and DC-last
  ordering. Do not bypass worker caps, retry/cooldown logic, canonical title rules,
  source attribution, duplicate checks or the request budget of one.
- Schedule stays `20,40 * * * *`; IT feed remains `7 */6 * * *`, budget one.
  Planned maximum stays 52 calls/day; caps remain 250/day, 1,000/week, 2,500/month.
- Priority expires December 14 at 00:00 UTC (December 13 at 7 PM ET). Normal
  ordering resumes automatically; the inert expression can be removed with the
  supplied rollback file. An installation after expiry fails closed.

Review/apply the migration only after explicit production approval. It refuses a
paused job, unexpected cadence or unknown sort shape, and is idempotent. It
patches existing command text without printing commands or retrieving keys.
Rollback removes only the marked expression and preserves other settings.

## Verification after approval

December 8 read-only preflight: Claude verified the active live job still uses
`20,40 * * * *`, has no ML marker, and contains the expected DC/attempt sort needle
once. Its eight-role `IN` term sorts ascending: false before true, so roles outside
that list (including ML) already precede the eight deprioritized roles. Claude
corrected its initial reversed-boolean interpretation after rechecking. The
fixture now uses all eight real role IDs; the migration's existing term position
is correct and does not require moving ML ahead of the normal role grouping.
The inert term remains after December 14 until rollback; its effect expires
automatically, and cleanup is an operational follow-up rather than a new call.

1. Check only job name, cadence, active state and marker presence; never log full
   cron commands. Do not manually invoke the provider.
2. Observe an ordinary eligible priority slot in `cron.job_run_details`, safe
   `net._http_response` fields, `ingest_runs` and the chosen cell.
3. Compare **inserted/updated**, fresh distinct coverage, deduplicated public
   results and salary sample methodology separately. Keep only genuine ML roles;
   do not reclassify data scientists or software jobs merely to inflate counts.
4. If upstream errors persist, preserve the worker's cooldown/caps and inspect
   diagnostics. Do not repeatedly force calls. Report evidence and limitations.

No manual Adzuna calls, paid searches, deployments, migrations, schedules, secrets
or catalogue rows were changed while preparing this PR. Franklin's 7 PM laptop
list includes the production-priority review.

## Validation actually run

- `npm.cmd ci --ignore-scripts --no-audit --no-fund` installed existing lockfile
  dependencies; no new dependency or lockfile change.
- `node --test tests/ml-coverage-priority.mjs tests/adzuna-schedule.mjs tests/ingest-role-cooldown.mjs`
  initially passed 20/21. The new test harness accidentally froze the stored
  priority expression's runtime clock. It was corrected to pin only the
  installation guard; production SQL was not changed in response.
- `node --test tests/ml-coverage-priority.mjs` then passed all 5 new tests.
  The 16 unchanged schedule/cooldown tests passed in the earlier combined run.
  Tests execute SQL against isolated PGlite, not production.
- Coverage includes all 48 daily slots (12 preferential), expiry, fallback,
  DC/non-IT precedence, target reached, future next-due, idempotence, exact rollback,
  paused/unknown jobs and no added provider request.
- `git diff --check` is clean. No full root-suite or React-build pass is claimed.
