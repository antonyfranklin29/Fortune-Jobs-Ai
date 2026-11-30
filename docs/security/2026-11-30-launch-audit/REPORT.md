# Fortune Jobs AI — scoped pre-launch security review

**Partial / incomplete runtime validation — November 30, 2026.** Reviewed commit `0c27a3af6ac0991fc0b95e3b3c9540e091948c17` on a clean original worktree. Profile: quick, scoped to login, payments, Jobg8 ingestion and partner navigation/logging. This is not whole-site coverage, a production penetration test or Jan 4 launch clearance.

No confirmed vulnerabilities or severities are assigned. Three independent reviewers retained source-grounded leads requiring runtime/configuration evidence. No target tests, browser, build, fixture, SQL migration, provider/feed/application link, real account or secret was executed, contacted or inspected. Windows has no approved OS sandbox: WSL is not installed, and Docker/bwrap/prlimit are unavailable. No dependency was fetched. Pure exported skill validator APIs passed on parent-owned in-memory records; the CLI's Windows safe-file reader could not run. No target-controlled artifact was promoted.

Four reconnaissance agents, one four-assignment hunter wave, one final coverage critic and three fresh independent verifiers were used (12 invocations; no user budget set). No compatible prior coverage ledger/findings exists. No prior confirmation is carried. The quick final critic found a test/live billing-mode coverage gap, explicitly deferred instead of another hunter wave. No clean-coverage claim is made.

## Confirmed findings

None. Source concerns must not be advertised as demonstrated vulnerabilities or as proven fixes.

## Needs validation

| Lead | Source-grounded boundary | Decisive missing evidence |
|---|---|---|
| Existing employer listings may retain paid publication privileges after expiry | employer-entitlement-expiry-existing-listings | No OS-enforced sandbox; no effective SQL chain or dummy-company expiry transition was executed. |
| Direct click RPC may bypass Jobg8 client admission | partner-click/anonymous-rpc-bypasses-jobg8-admission | No OS-enforced sandbox is available for a bounded disposable SQL proof. |
| URL session import lacks browser sign-in binding | react/shared/supabase:implicit-url-session-unbound | No required OS-enforced sandbox is available; no target code, browser acceptance, navigation persistence or dummy resume mutation was executed. |

## Positive source patterns

- Exact local return-page allowlists; signup context does not grant employer roles; callback text is rendered safely.
- Confirmed bearer identity, personal customer scope and active company-owner checks precede billing operations. Prices and return destinations are server-selected.
- Stripe raw-payload HMAC and five-minute timestamps precede webhook state processing; current subscriptions are reread and privileged storage writes are restricted in source.
- Jobg8 authenticates before fetching, uses a server-configured no-redirect URL, rejects DTDs, bounds streaming ZIP/XML and uses service-only lease-fenced, source-scoped staging/publication.
- Descriptions remain plain text/React text. Jobg8 navigation is click-only, validates HTTPS/no-userinfo, preserves signed URL bytes and isolates the new window. WhatJobs URLs remain untouched.

## Coverage and limits

{"out_of_scope": 3, "candidate": 4, "covered": 5, "deferred": 1} UTC/host timestamps do not alter the reviewed source ref. Source checks, not runtime tests, support these states. Candidate units may share one independently verified root-cause record. Out of scope: AI/LLM internals, backup/restore, whole dependency/history and deployment/supply-chain audits, and unrelated RLS surfaces. Actual migrations, secrets/modes, Supabase redirect/session policy, gateway header provenance, provider QA billing and deployed asset hashes are unobserved.

## Before Jan 4

Provide an isolated disposable validation environment meeting the skill controls; run only the bounded local plans in NEEDS-VALIDATION.md. Review proposed code hardening separately. Settle the employer downgrade notice/grace/no-selection policy and verify reconciliation before paid launch. Complete the deferred test/live billing-mode transition review. No production change is authorized by this report.
