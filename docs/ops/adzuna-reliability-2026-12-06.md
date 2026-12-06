# Adzuna hour-boundary failures

## Diagnosis

Read-only production checks at approximately **2026-12-06 07:31 UTC** over the previous 72 hours:

| Start minute (UTC) | Failed | Partial | Succeeded | Requests |
| --- | ---: | ---: | ---: | ---: |
| 00 | 47 | 25 | 0 | 72 |
| 20 | 0 | 72 | 0 | 72 |
| 40 | 0 | 72 | 0 | 72 |
| 07 (IT feed) | 0 | 0 | 12 | 12 |

The latest failed cell was Security Engineer / Massachusetts at 07:00 UTC, recorded as `source_503`. Failures also span software, healthcare, support and architecture titles and several states. Successful neighboring runs prove the account can still fetch listings. This is a strong timing correlation, **not proof of the upstream cause**. It does not establish that every affected role/state would succeed at a different time.

The previous role-wide cooldown is still useful for sustained failures across states, but a success in another state clears that cooldown. It cannot prevent isolated failures recurring at the hour boundary. The existing last-good catalogue must be retained.

## Minimal mitigation

Move **only minute 00 to minute 05**: `*/20 * * * *` becomes `5,20,40 * * * *`.

- Still 72 coverage calls/day plus four IT-feed calls/day: approximately 76 total, subject to the unchanged shared caps.
- Budget stays 1 per run; daily/weekly/monthly worker limits remain 250/1,000/2,500.
- Minute 20, minute 40, the IT feed, all provider parameters, all selection/cooldown logic, secrets and source flags stay unchanged.
- The migration changes the cron schedule field only. It does not call the worker/provider, re-run failed cells, alter job data or deploy an Edge Function.
- Apply during UTC minutes **06–59**. At that point the old minute-00 and new minute-05 slots have both passed, so activation cannot add a catch-up call. The migration enforces this guard, refuses unexpected/paused/missing/duplicate jobs, and is idempotent.

## Validation

`node --test tests/adzuna-schedule.mjs`: **9 passed, 0 failed**. Isolated PGlite executes the migration with only the clock source pinned. Covers exact preservation of command and active state, other jobs, explicit old schedule, reruns, paused/unknown jobs, unsafe application times, missing/duplicate jobs, and unchanged daily/remaining call counts. A restricted-reader test reproduces Supabase's cron-table permissions: direct row locking is denied, but the supported security-definer `cron.alter_job` API works.

The first production application attempted `FOR UPDATE` on the extension-owned cron table and was denied. Its transaction rolled back without changing the schedule. The corrected migration reads the job and writes only through `cron.alter_job`; no permissions are broadened.

`git diff --check`: clean. No worker or frontend implementation changes, so no new live search, auth, AI, email or Apply test is needed. The root suite was not rerun for this SQL-only fix; the last combined release run had 342 passes and 31 existing legacy failures. Do not report that suite as green.

## Production verification

1. Record job id/name, schedule, active status and a command hash privately, never the command or header values.
2. Apply `migrations/pending/20261206_adzuna_hour_boundary.sql` in the safe time window after release review. Compare the command hash/active state and verify IT feed/cooldown guard/budget are unchanged.
3. Observe the normal minute-40 run and first shifted minute-05 run. Read `cron.job_run_details`, `net._http_response` and `ingest_runs`; a worker HTTP 200 alone is not ingestion success. Do not trigger extra provider requests.
4. If the shifted run fails, record its cell error and preserve backoff/catalogue. The timing hypothesis is then insufficient; do not multiply calls or claim success. If it succeeds, report recovery observed, with longer-term provider reliability still unproven.

Rollback: during UTC minutes 06–59, restore the privately recorded old schedule for this job using `cron.alter_job`. Do not restore an old command, which would remove the already-released cooldown. Rolling back timing does not repair Adzuna availability.

## Read-only outcome query

```sql
select extract(minute from started_at)::int as minute, status,
       count(*) as runs, sum(requests_used) as requests,
       sum(inserted) as gross_inserts
from public.ingest_runs
where source = 'adzuna' and started_at > now() - interval '72 hours'
group by 1, 2 order by 1, 2;
```

Provider requests remain on the documented [Adzuna search API](https://developer.adzuna.com/docs/search). No changed API parameters or assumed provider guarantees are introduced here.
