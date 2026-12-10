# Free / Pro comparison and lifetime search allowance — December 10, 2026

Franklin approved comparison design C and clarified **10 total**, not daily or
monthly, for Free accounts. This branch prepares the change; it does not activate it.

## Product behavior

| | Free | Pro |
|---|---|---|
| Account searches | 10 total, no reset | Unlimited |
| Results/search | Up to 10 | 50+ (existing internal maximum 100) |
| AI Coach actions/day | 25, unchanged | 50, unchanged |
| ATS resume score and application tracker | Included | Included |
| Price | $0 | $9.99/month, unchanged |

- Both Quick Match and Live Search use the same account allowance. Starting a
  new search counts once, including a search that returns no matches. Technical
  failures retain their receipt: Retry or reload the same page without another
  debit. This is admission accounting, not a charge for each network request.
- New submissions create a new browser history entry/receipt, even with the same
  query. Sorting, pagination, job selection, Next/Previous, saved jobs and tracker
  actions do not create a search. Reloads reuse the history-entry receipt.
- The comparison shows the server-returned remaining allowance. After ten,
  a dismissible plan-comparison popup politely invites the person to keep their
  search moving with unlimited Pro searches. It offers Close, Not now and
  Escape, traps keyboard focus using native modal behavior, scrolls within the
  viewport, and restores focus to Compare plans on dismissal. The comparison
  remains inline after dismissal and can be reopened without another search.
  It appears only on a declined new search, never on the successful tenth search.
  A clear upgrade panel replaces the search request; no catalogue/provider
  request runs for that blocked search. An empty match is not shown as a quota
  failure, nor is a quota failure presented as zero matching jobs.
- Public home previews and existing signed-out ten-result previews remain
  unchanged. Direct shared job details remain accessible after the allowance is
  used. They do not debit the allowance. This is an **account product limit**,
  not a new access-control wall around public catalogue/SEO data: the existing
  anonymous catalogue policy and provider anti-abuse protections are unchanged.
- All existing accounts get ten searches at activation. Incomplete/editable
  historical search records are not backfilled. Clearing history or browser
  storage cannot reset the account counter. Account deletion removes the new
  rows by cascade; a newly created account is a separate account.
- Pro is checked against the stored subscription on the server, using the
  existing active/trialing and paid-period rules. Pro searches do not consume
  the remaining Free allowance; downgrade resumes the previous Free balance.
- No Stripe prices, keys, checkout/webhook code, source budgets, cron jobs or
  Jobg8 January 4, 2027 visibility rules change. Unlimited account searches do
  not override provider capacity, availability or anti-abuse rate limits.

## Implementation and release order

1. Review the comparison, updated Profile/Terms/Privacy copy and SQL migration.
2. Obtain applicable production-release approval. The migration is **pending**;
   neither the ledger nor a new plan restriction is live from this PR alone.
3. Apply `migrations/pending/20261210_free_search_allowance.sql` once, using the
   normal reviewed database release process; verify ACL/RLS with its final reads.
4. Export the React build to the Pages root, including updated Terms/Privacy and
   all affected entry points, retain old assets, and release the matching site.
   Do not deploy this client ahead of the RPC: signed-in searches fail closed
   with a retry message if the allowance service is unavailable.
5. Verify new Free search admission, tenth/eleventh boundary, reload, shared
   details, upgrade and downgrade using an explicitly authorized test account.

Rollback the website first. Leave the ledger intact when rolling back just the
UI so usage is not silently reset. Destructive SQL rollback is listed in the
migration for a separately approved full rollback.

## Server properties

`search_allowance` obtains the caller from `auth.uid()`. Clients cannot provide a
user ID, plan, result cap or count. A per-account transaction lock makes parallel
search admission and receipt replay atomic. Receipts are bound to a query/filter
fingerprint; the database stores only its hash, UUID and creation time. RLS is on
and clients cannot read or modify either ledger table directly. Anonymous callers
cannot execute the RPC. Status-only calls do not debit a search.

## Verification

- `npm.cmd test --prefix react -- --maxWorkers=2`: **297 tests passed, 46 files**.
- `npm.cmd run build --prefix react`: **passed; 16 exported pages/assets verified**.
- `PLAYWRIGHT_MODULE=… CHROMIUM_PATH=… node tests/plans-layout.mjs`: **passed**
  with synthetic account/catalogue/RPC responses only; 390×844 phone, 1440×844
  desktop, exhausted Free, and Pro. Phone Saved tab is unobstructed; comparison
  fits the viewport; reload reuses the same receipt; blocked searches perform
  zero catalogue requests. No live API, analytics, checkout or email call.
- PostgreSQL admission/concurrency/permission checks run in the separate
  `Search allowance database checks` workflow against a disposable PostgreSQL
  16 service, with no repository/production secrets. The fixture and Python
  runner both refuse every database name except `search_allowance_test`.

Screenshots in `docs/review/free-pro-lifetime/` show the built UI with synthetic
test data. No generated root HTML/assets are included before release approval.
