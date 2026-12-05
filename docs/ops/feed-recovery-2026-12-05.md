# Feed reliability and recovery — December 5

## Findings

Read-only production checks at approximately 05:00–05:16 UTC:

- 30,492 open U.S. catalogue rows; 19,650 were posted within 30 days at 05:15:49 UTC. The remaining 10,842 are outside that posting window, not necessarily closed jobs.
- The public report and private `ingest_coverage` view independently agree: **34 / 1,989 role/state cells** reach 50 fresh distinct listings. There are 39 configured roles and 50 states plus D.C. This target is not complete.
- Previous 24 hours: 14 failed Adzuna runs, 58 partial and 4 successful; 76 requests and 1,578 gross inserts. Inserts do not measure net growth. Last-error groups identify HTTP 503 for home-health-aide and licensed-practical-nurse across different states. These are upstream failures; their underlying cause is unconfirmed.
- Cell backoff already exists, but cannot protect the same failing role in other, untouched states. The worker's tracking read also stopped at the first PostgREST page, omitting cells beyond 1,000.

## Changes on this branch

1. Page through tracking cells, bounded at 10,000 and blocked if the read is incomplete. No provider request occurs when tracking cannot be read safely.
2. Three distinct states with transient errors (`source_5xx` or transport/invalid-response `source_0`) within 24 hours cool that role for six hours after its latest failure. A later successful cell clears the cooldown. Expiration allows the next normal scheduled request to check recovery; there is no extra probe or retry request. Force does not bypass the guard.
3. Fix sorting for two never-attempted cells, so shortage and alphabetical tie-breakers work consistently.
4. Report the 50-job coverage target separately from overall catalogue availability; include D.C., distinct title/company/location keys, real posting dates, and source-specific sighting windows. Do not label the coverage target complete because the availability check passes.
5. Add a pending SQL file that excludes cooling roles from the existing cron's selection. This lets other roles continue during cooldown. It preserves the existing ordering, schedule and budget. It refuses unexpected scheduler text and is idempotent.

No existing listing is closed by these changes. No title queries, attribution, partner links, secrets, provider caps or source flags change. Source failures are contained, not claimed to be repaired at Adzuna.

## Release order — approval still required

1. Review this PR. Save the current cron command privately for rollback; never paste it into logs or chat.
2. Deploy `job-ingest` including `role-cooldown.mjs`, with its existing internal authentication settings. Verify unauthenticated POST rejects without a provider call.
3. Apply `migrations/pending/20261205_adzuna_role_cooldown.sql` separately. The production predicate was checked read-only: the expected `where c.fresh_distinct < 50` occurs exactly once.
4. Verify cron name/schedule/active status, without printing its command. Observe the next two normal scheduled runs and the private `ingest_runs`/HTTP response records; do not trigger extra provider runs.
5. Re-run the public report after release. Keep the 50-job target open until measured coverage reaches it. Do not increase the allowance or close older active listings to manufacture progress.

Rollback: restore the privately saved cron command and prior worker, then remove the cooldown function. No data rewrite is required.

## Other priorities checked separately

### Analytics

`seo_gsc_daily` and `seo_index_status` do **not** exist in production (`to_regclass` checks). The collector migration is still pending. The GSC workflow is manual-only and its required repository secrets are not configured. The collector tests include graceful missing-credential handling, not proof of real collection.

Franklin must create/authorize the read-only Search Console service account and add its JSON directly to GitHub Actions secrets. Never paste it into chat. Follow `docs/ops/seo-gsc-setup.md`; after migration approval and private credential setup, run one manual collection and inspect its report. Cloudflare real-visit dashboard verification remains open; a beacon alone is not evidence of recorded visits.

### Recovery

Supabase's authenticated `backups list` shows seven completed physical backups dated November 28–December 4, latest **2026-12-04 12:28:36 UTC**. PITR is off. No plan purchase or production restore was performed.

Synthetic encryption/restore, wrong-key and tamper checks pass. They do not establish a real off-site restore. The OneDrive destination is not confirmed and the existing Bitwarden recovery key was not accessed. Completing the drill requires an owner-confirmed private destination and local key entry, plus an isolated restore target with email/payment/webhook activity disabled. Do not restore over production or buy a new project automatically.

Database backups exclude Storage object bytes: [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups). Private resume/avatar objects require their own encrypted backup and verification.

## Read-only queries

```sql
select count(*) as cells, count(*) filter (where fresh_distinct >= 50) as at_least_50
from public.ingest_coverage;

select to_regclass('public.seo_gsc_daily'), to_regclass('public.seo_index_status');

select canonical_role, last_error, count(*)
from public.ingest_cells
where source = 'adzuna' and last_failure_at >= now() - interval '24 hours'
group by canonical_role, last_error;
```

Evidence is time-sensitive. The public catalogue JSON in this PR records its own check timestamp. No credentials or user records are included.

## Validation

- `node --test tests/ingest-role-cooldown.mjs tests/catalogue-health.mjs tests/job-ingest.mjs`: **35 passed, 0 failed**. SQL runs only in isolated PGlite; the test checks JS/SQL agreement, idempotence, successful recovery and refusal of unexpected cron text.
- `deno test --allow-env --allow-read --no-check --import-map=tests/deno/import_map.json tests/job-ingest-worker.ts`: **26 passed, 0 failed**. Mock Supabase and Adzuna only, including a 1,000-row page boundary and a zero-spend forced request during cooldown.
- `node --test tests/private-backup.cjs tests/seo-gsc.mjs`: **10 passed, 0 failed**. Synthetic backup tests and mocked collector tests; no real restore or GSC collection.
- The `package.json` root test file list, run with `node --test --test-concurrency=1`: **326 passed, 31 failed**. The same 31 failure names occur in the updated tech-role branch; existing legacy HTML/Make checks remain. The root suite is not green.
- `node scripts/catalogue-health.mjs`: read-only public report, whose 34 filled cells agree with the independent private SQL aggregate.
- `git diff --check`: clean.
