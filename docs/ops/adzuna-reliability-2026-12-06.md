# Adzuna hour-boundary failures

## Current findings and temporary containment

The normal09:00UTC request (run2320, Software Engineer/Maryland) failed with a providerHTTP503, HTML response and nginx server header. The bounded diagnostic category was `unclassified`, with no numericRetry-After or cacheAge. This does **not** prove a quota, timeout or validation cause. The provider/its gateway needs further review; do not report the503 issue as permanently repaired.

Temporarily retain only minutes20/40 (`20,40 * * * *`), where all144 observed requests in the checked72-hour window returned partial results without provider errors. This is **containment**, not proof of future reliability. Maximum planned use falls from76 to52calls/day (48coverage+4feed); per-runbudget1 and all sharedcaps remain unchanged. It may slow coverage compared with a fully healthy3-slot schedule. No extra API calls, retries, plan purchases or credential changes.

The query correction is separately proven:08:40sameTPM/NY search reported122sourcejobs/fetched50/kept46/inserted45 (one database rejection preserved canonical priority), versus0sourcejobs with the old query at08:20. Live Quick Match finds a new job on desktop1440px and phone390px without pageerrors or horizontal overflow. The original command was restored after each one-slot check; no forcedretry remains.

Latest full root run after query correction:408tests/377passed/31unchanged legacy failures. Subsequently widened quota-wording recognition:15helper+28mockworker tests passed; this is diagnostic coverage, not evidence of a quota fault.

Adzuna's account dashboard was signed out, so actual account limits/billing could not be reverified. Owner sign-in and provider support may be needed if gateway503s recur. No account or plan change was attempted. Keep the successful code/query fix and safe diagnostics; review the source incident before restoring a third slot.

## Query correction

Nine recently added roles used a concatenation of different aliases as a single title query. Examples: `technical program manager TPM`, `database administrator DBA`, `security engineer penetration tester`. Such strings unnecessarily require canonical titles to include additional aliases when all terms are required. They are not a documented phrase-alternatives expression.

Use one focused primary phrase per request instead. All title include/exclude rules and precedence remain identical; aliases still classify in career feeds. Regenerated all four worker configurations. The generated SQL classifier is unchanged after newline normalization, so no taxonomy migration is necessary. This does not claim that every alias is separately queried.

Before correction, the same TPM/NY query failed at08:05 and completed at08:20 with **0 source results**, not just rejected rows. A self-restoring substitution in the existing08:40 slot will validate the focused query against the same state/role, still budget1 and no extra call. Its08:39–08:41 window must never be replayed later.

Validation:30 focused Node/PGlite tests and28 mocked worker tests pass. Includes a provider test requiring all query terms, where ordinary `Technical Program Manager` must remain eligible without the redundant acronym; classifier aliases and four generated copies agree. No existing job is relabeled.

## Trial result — timing hypothesis insufficient

The 08:05 UTC shifted request (run2316, Technical Program Manager / New York) also failed with `source_503`. The normal07:40 request (run2315, same role/New Jersey) returned a partial pass. The original `*/20` cadence was restored at approximately08:09 UTC; do not reapply the obsolete phase experiment. No additional provider test request was made.

The next step preserves error status but adds fixed-category, numeric diagnostics from at most4KiB of the provider error body. No raw text, credentials, URLs or arbitrary header values leave the helper. A one-slot, self-restoring command rechecks the failed NY query INSTEAD OF the already-budgeted08:20 request, retaining budget1 and all worker guards. Its08:19–08:21UTC window expires automatically. If the expected window is missed, the original command runs and is restored; it never adds a provider request.

Validation:12 diagnostic helper tests,27 mocked worker tests and3 isolated one-slot SQL tests pass. The slot tests verify one request, correct substitution, normal fallback, self-restoration and expired-preparation refusal. The latest full root suite before this diagnostic change had351 passes/31 unchanged legacy failures; do not claim it is green.

The sections below describe the earlier hypothesis and experiment, not a completed repair of Adzuna's service.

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
