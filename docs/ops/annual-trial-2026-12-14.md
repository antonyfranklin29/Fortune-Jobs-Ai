# Annual Pro and no-card trial — December 14, 2026

Status: branch only. No migration, secret, Stripe object, deployment, email or production trial created.

## Product contract

- Free stays at 10 lifetime account searches, up to 10 results/search and 25 AI actions/day.
- Monthly is the default: $9.99/month. Yearly: $99 upfront, renewing yearly, $8.25/month equivalent; $20.88 (about 17%) below twelve monthly payments. Same Pro features.
- A verified account explicitly starts a 360-hour trial. No card, automatic charge, reminder email, cron, or Stripe trial subscription. Server time decides expiry. Trial searches preserve the Free ledger; saved jobs/tracker stay available.
- Paid Stripe access takes priority. Buying Pro during a trial charges today, without credit for remaining trial days. An account with a previous Stripe subscription is not trial eligible.
- One claim per lowercase/trimmed verified email and account. The private HMAC eligibility record survives deletion with user_id set null. Different email addresses are not universally identifiable as one person; no fingerprinting/IP tracking. Do not promise one trial per human.
- Draft refund wording retains the existing 7-day full first-payment and 2-day unused-renewal rules for either cadence. Otherwise no partial-period refund, subject to applicable rights. Franklin must approve this annual policy before release.

## Implementation / privacy review

`billing_private` must never be exposed through PostgREST. Both tables have RLS and no client privileges. Its random HMAC key is generated inside the migration; no plaintext email/key/hash is returned to clients. Retain the key and eligibility ledger together while the trial program operates. The Privacy page and deletion notice explicitly disclose this retention; release approval must include it.

`pro_access_for(uuid)` is service-role only. `my_pro_access()` and `start_pro_trial()` are caller-bound. AI and the existing atomic search ledger use `is_pro`, backed by that shared decision. Stripe checkout checks the paid source so a local trial does not prevent buying Pro. No grants are added to private tables.

A private trigger marks an existing trial converted only when a stored Stripe subscription becomes active/trialing. Incomplete or failed checkout preserves the trial. After paid activation, cancellation/refund or a later incomplete checkout never revives it.

The migration patches only the deployed search allowance entitlement predicate and aborts if its expected definition changed. Existing receipt/usage rows remain untouched. No public-job RLS, ingestion, provider budgets, Jobg8 timing or employer billing changes.

## Release gates — not executed

1. Pass secret-free hosted React tests/build, mocked Stripe/email tests and disposable PostgreSQL tests. Claude independently reviews the PR.
2. Franklin approves annual refund wording and retained trial eligibility hash/key.
3. With explicit approval, provision a recurring USD price `fortune_pro_yearly`, unit_amount 9900, interval year/count 1, active. The checkout refuses a missing/mismatched annual price and never auto-creates it. Review Stripe renewal reminder configuration before annual release; do not enable portal plan switching as part of this change.
4. Apply the reviewed migration once (pgcrypto must already exist in `extensions`). **Hard gate:** verify the new `billing_interval` column and `pro_access_for`/`my_pro_access`/`start_pro_trial` RPCs exist before deploying any changed function. Deploy billing-webhook, billing and account-email only after that verification, then export/release React and informational pages. Earlier function deployment would break webhook writes/checkout. Set the Terms effective date to the actual approved release date. Existing active subscribers need their `billing_interval` backfilled from Stripe by an approved process; null remains monthly for legacy monthly subscriptions.
5. Verify auth-only plan reads, trial claim idempotence, exact deadline and Free balance preservation in an approved test account. Verify monthly/yearly checkout and webhook/receipt using approved Stripe test fixtures before allowing a real payment. No real checkout or email has been tested by this PR.

## Rollback

Revert the website and billing/email deployments first. Restore the previous `is_pro` and search_allowance predicates from the existing migrations, and remove public trial RPC grants to stop new claims. Retain the private key/ledger and the nullable interval column; dropping them would erase eligibility history and cannot be called a safe rollback. Honor already granted trial deadlines or explicitly communicate any early termination.

## Validation commands

Hosted only (Franklin explicitly approved the secret-free GitHub Actions exception December 14):

```
cd react && npm ci && npm test && npm run build
deno test --no-check --allow-env --allow-read=supabase/functions,tests tests/billing.ts tests/billing-plans.ts
psql -X -v ON_ERROR_STOP=1 -f tests/sql/search-allowance-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f migrations/pending/20261210_free_search_allowance.sql
python3 tests/sql/search_allowance_test.py
psql -X -v ON_ERROR_STOP=1 -f tests/sql/pro-trial-fixture.sql
psql -X -v ON_ERROR_STOP=1 -f migrations/pending/20261214_annual_pro_trial.sql
python3 tests/sql/pro_trial_test.py
```

Results are recorded in the PR after the runs finish; this document does not assert they passed.
