# Annual Pro and card-required Stripe trial — December 14, 2026

Status: branch only. Franklin changed the requirement after the original no-card review. This document and the current PR supersede that proposal. No migration, Stripe object, deployment, email or production trial created.

## Product contract

- Free: 10 lifetime account searches, up to 10 results/search, 25 AI actions/day. Pro: unlimited account searches, 50+ results/search, 50 AI actions/day.
- Monthly default: $9.99/month. Annual: $99/year in one payment ($8.25/month equivalent, saving $20.88/about 17% against twelve monthly payments).
- The eligible verified user explicitly selects a plan and starts a 15-day trial through Stripe Checkout. A card is required and collected only by Stripe. No subscription charge today; after 15 days Stripe automatically charges the selected $9.99/month or $99/year plus applicable checkout tax, until cancelled.
- Show the recurring price, full annual charge and cancellation requirement next to the trial button and in Checkout. Profile and trial confirmation show the server-supplied exact trial deadline/first charge. Cancel via the Stripe portal before that time to avoid the first charge. Trial cancellation preserves access through the trial deadline when Stripe's cancellation is scheduled at period end; account deletion ends access immediately.
- Trial searches preserve the Free ledger. Saved jobs/tracker remain available after downgrade. Card details never enter Fortune Jobs AI forms/database.
- One trial per normalized verified email/account. Private keyed email hash and use timestamp survive account deletion, with user_id set null. This is not a universal identity check: aliases/email changes/different addresses are not equivalent to one person. No device/IP tracking.
- Existing/former Stripe-subscription accounts are not trial eligible. This conservatively includes incomplete historical subscriptions. Do not advertise eligibility as guaranteed.
- Draft refund terms retain existing 7-day full first-payment and 2-day unused-renewal rules for either cadence. Otherwise no partial-period refund, subject to applicable rights. Trial signup is not the first payment; the refund window starts with the actual first charge.

## Implementation

Stripe is the only entitlement authority. There is no local trial grant and no `start_pro_trial` RPC. `my_pro_access()` is caller-bound. `pro_access_for(uuid)` and `is_pro(uuid)` are service-only. Trialing requires a future stored Stripe `trial_end`; an expired/null deadline fails closed. AI and search use the same server decision. The deployed atomic search ledger is preserved, changing only its duplicated entitlement predicate.

Server-only `reserve_pro_trial` grants no access. A verified eligible user's private reservation UUID is the Stripe Checkout idempotency key. Concurrent same-plan retries reuse it. A reservation lasts 46 minutes and its Checkout expires at 45 minutes, preventing overlapping trial sessions. An unused expired reservation can be rotated/retried; a completed trial is marked used by a private trigger on the authoritative subscription write. A different plan cannot open during the reserved checkout window: the error explicitly asks the user to finish that checkout or wait until it expires. Network failures can require retrying/waiting for reservation expiry. No raw email/key/hash is returned to the browser.

Checkout fixes `trial_period_days=15`, `payment_method_collection=always`, card payment methods, and missing-payment-method cancellation. Browser-supplied amounts/trial durations are ignored. Promotion codes are disabled. Annual price lookup validates amount/currency/interval/count; missing/mismatched annual configuration fails without auto-creating a Stripe price. Customer creation and trial Checkout use server-owned idempotency keys.

Webhook stores `trial_end`/billing interval. Trial starts send `pro_trial_started`, not a paid-subscription receipt; first active subscription sends `pro_started`. The pending migration extends the email kind constraint without dropping existing allowed kinds. No reminders are sent by this PR; configure Stripe's trial-ending reminders before activation.

`billing_private` must never be exposed through PostgREST. Tables have RLS and no client grants; the random HMAC key is generated in the migration. Retention while the trial program operates is disclosed in Privacy/account deletion and requires final release approval. No changes to jobs, source budgets, ingestion, employer billing or Jobg8 January 4 release.

## Release gates — not executed

1. Pass secret-free hosted React tests/build, mocked Stripe/email tests with no Deno network permission, and disposable PostgreSQL tests. Get Claude's renewed review: the earlier no-card approval does not cover this design.
2. Franklin approves annual refund wording, retained eligibility hash/private key and card-required automatic subscription release.
3. With approval, provision active USD recurring `fortune_pro_yearly`, amount 9900, yearly/count 1. Configure/test Stripe's trial-ending reminder emails and customer portal cancellation during trials, and verify Checkout's automatic-charge disclosure. Do not activate automatic charging before those tests pass. Review renewal reminder settings for annual subscriptions; do not enable portal plan switching.
4. Database FIRST: apply the reviewed migration once; pgcrypto must already exist in `extensions`. Verify `billing_interval`, `trial_end`, `reserve_pro_trial`, `pro_access_for`, `my_pro_access`, the trial-use trigger and updated email-kind constraint. Then deploy account-email, billing-webhook and billing, then export/release React + informational pages. Set real policy effective dates at release. Backfill existing subscriber intervals from Stripe through an approved process; legacy null means monthly in the UI.
5. In approved Stripe TEST mode, complete trial checkout with a test card, assert no initial subscription charge, webhook activation and confirmation, cancellation before first charge, and simulated conversion/payment failure. Verify Free balance preservation and deadlines. Also verify expired checkout retry/idempotency and annual full-charge wording. No real customer card, payment or email has been tested here.

## Validation commands

Franklin approved secret-free hosted GitHub Actions validation for this billing change December 14. No production secrets, live providers or emails:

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

Results are recorded on the PR after completion; prior no-card results do not validate this revision.

## Rollback

Revert website and billing/email deployments first. Disable new trial checkout before rollback, but preserve the webhook/portal support needed to cancel or honor any already-started trial and its upcoming charge. Do not leave customers with an inaccessible auto-renewing trial. Restore entitlement/search predicates only after honoring or explicitly cancelling affected trials. Retain private eligibility records/key and nullable subscription columns; deleting them erases repeat-trial history. No production rollback has been executed.

## References

- https://docs.stripe.com/payments/checkout/free-trials
- https://docs.stripe.com/api/checkout/sessions/create

## Activation validation — December 14 ET

Franklin approved activation. Annual live price fortune_pro_yearly is provisioned at USD9900/year. Trial-ending7day reminders, upcoming-renewal reminders and the customer-portal management link are enabled. Existing portal cancellation is end-of-period; plan switching remains off. Legacy payment-update links/global legal branding were not changed.

The legacy test-mode environment refused Checkout with permission_prohibited_by_controlling_platform. Stripe explicitly recommends a general sandbox instead when test mode is unavailable: https://support.stripe.com/questions/how-do-i-test-my-integration-when-test-mode-isnt-available . An existing separate sandbox was used; no live keys or platform permissions were changed.

Observed sandbox contract validation: card-required Checkout completed with a synthetic test card; amount_total0,livemodefalse; subscriptiontrialing; trial_start1797307731/trial_end1798603731 (exactly15days). Settingcancel_at_period_end confirmedcancel_at=trial_end. To simulate conversion, the synthetic cancellation was reversed and trial ended early; firstinvoice amount_paid999USDcents/statuspaid/livemodefalse. Finaltestsubscriptioncancel_at_period_endtrue. This validates Stripe's contract, not a production FJA user or real charge. App entitlements, failure cases, idempotency and email routing are validated in the offline/mock/disposableDB suites.

The sandbox exposed a newer-default API breaking change removingpayment_method_types. Billing and its mirrored webhook helper now explicitly pin2026-08-26.dahlia, verified by those sandbox requests. GET/POST regressiontest covers the version header and preserved card requirement. No account-wide API upgrade is performed. Changelog: https://docs.stripe.com/changelog/endive/2026-09-30/remove-payment-method-types-checkout-sessions .

Hosted checks at eeb7fd0e: React/build49461178638PASS; auth/build49461178748PASS; annualbilling49461178818PASS (26offlineDeno,8allowance+9trialSQL). Initialhelperparityfailure was fixed by synchronizing the existingmirrored helper. No test was removed or weakened.
