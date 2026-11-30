# Proposed remediation — review branch only

The source audit is anchored to original clean commit `0c27a3af`. All three leads remain **needs validation**, with no severity. The following are proposed source fixes after that audit, not demonstrated exploit fixes. No target tests, build, browser, SQL or provider was executed on this host. `git diff --check` checks whitespace only. The original skill validator APIs passed on in-memory parent records; their CLI safe-file reader is unsupported on Windows.

## 1. Browser-bound callbacks

`react/src/shared/authOptions.js` selects PKCE and is used by the shared client. Legacy `auth.js` selects the equivalent policy. The committed SDK source rejects an implicit-token callback when PKCE is configured; acceptance and normal-flow behavior must still be tested in a sandbox.

New regression specifications use the actual locally installed SDK with a fully injected Auth fixture: reject unrelated implicit session tokens in React and legacy policies; show the prior implicit policy accepting the fixture as a negative control; and exchange a bound PKCE code with the stored verifier. No real account, key, token, resume or network is involved. A VM used to capture the legacy configuration is instrumentation, not an isolation boundary.

Release impact: new Google/email callbacks must complete in the browser that initiated their PKCE flow. Existing valid stored sessions can still refresh in source; confirm that behavior in staging. Old implicit links must not silently import sessions: users may need a fresh link. Review branded email templates and redirect allowlists, and test signup confirmation, Google signin, password recovery, logout and existing-session refresh with disposable accounts before approving release. Do not change Auth settings or send email as part of this review. The committed root login.html still points to the old implicit-flow bundle. Source changes alone do not update it: after sandbox validation, the normal approved React rebuild/export and static release are required. No generated bundle was rebuilt here.

## 2. Separate Jobg8 telemetry authority

The pending migration moves the existing validation/bot/global-limit implementation behind an owner-only helper. The unchanged public RPC name permits only WhatJobs. A new Jobg8-only RPC is executable only by service_role. The edge logger uses it after the existing admission step. This closes the direct visitor write door in source without depending on caller-supplied role/header strings. Existing global bounds, minimal telemetry fields and private tables are retained. WhatJobs and Adzuna application URL text/bytes are not changed, no application links are requested, and ingestion behavior is unchanged.

Regression specification proves visitor rejection through both Jobg8 SQL doors, denial of direct helper access, retained WhatJobs support, service-only insertion, shared global cap and explicit rollback. It is authored but **not run**.

After validation and Franklin's explicit release approval: apply `migrations/pending/20261130_partner_click_authority.sql` before deploying the updated partner-click function. An old edge logger would fail closed for Jobg8 telemetry during this interval, without blocking Apply. Do not rerun historical function-replacement migrations afterward. Inspect effective ACLs/definitions as part of the authorized release. A rollback file is provided; rolling back deliberately restores the old visitor authority and needs separate approval. No migration or function deployment occurred here.

## 3. Employer expiry and deferred mode review

No automatic employer delisting or paid-plan policy was invented. Franklin/Claude must settle notice/grace timing and a deterministic no-selection fallback that covers direct and feed jobs, then validate reconciliation in an isolated dummy-company fixture. Keep this as a release gate before enabling paid employer publishing.

The final quick coverage critic also identified a separate billing test/live mode transition gap. It is **deferred**, not a finding or a completed review. Review test/restricted key recognition, stored test-mode entitlements, customer reuse across modes and the owner tester policy in a separate bounded pass; no key values need be revealed. No Stripe secrets, prices, hooks, billing flags or code were changed by this branch.

## Execution gate and validation plan

Provision an OS-enforced disposable sandbox with no external network (isolated loopback only if needed), empty allowlisted dummy environment, read-only source/toolchain, scratch-only writes and scratch-local home/temp/caches. Suggested focused limits: one CPU, 768 MiB RAM, 16 processes, 128 MiB scratch, 1 MiB per captured output and 60 seconds per fixture. Do not install or fetch dependencies. Do not expose host credentials, homes, sockets or shared services. Use race-safe no-follow regular-file promotion only if retaining executed output. Without those controls, do not run target code.

Inside that approved environment only, with dependencies already present:

- From the repo root: `node --test tests/partner-click-authority.mjs tests/source-tracking.cjs tests/partner-protection.mjs tests/jobg8-feed.mjs`.
- From react: `node node_modules/vitest/vitest.mjs run src/shared/auth-callback.test.js`.
- Then relevant existing auth/billing suites and the release build, in separate disposable scratch copies with appropriate limits. No current test-pass or baseline-failure comparison is claimed for this audit.

Review source fixes and runtime evidence separately. This branch does not clear the Jan 4 launch gate by itself. No merge, deployment, migration, secret, cron, paid provider call, real-account test or application-link check was performed.

## Independent source review

A fresh remediation reviewer found no blocking source issue in the PKCE wiring, fixture SDK API shape or SQL grants/wrappers. That review did not execute tests or validate runtime effects. Generated root bundles remain unchanged, and rollout must not be described as active.

## Update 2026-11-30 (Claude, validation run)
- Ran the fixtures in an isolated Linux container. Two specs had test bugs (verifier stored as raw text instead of JSON; `auth.js` path not resolvable under Vitest); fixed, and all four auth-callback specs pass, including the negative control. React suite: 193/193. Root suite: same 32 known baseline failures as main.
- Dropped the Jobg8 click-authority migration and partner-click change: the same gap was already closed live on 2026-11-30 by `migrations/pending/20261130_public_rpc_hardening.sql` (log_partner_click refuses jobg8 from anon/authenticated callers).
- Added login-page messages for email links opened in a different browser (PKCE has no verifier there): signup links say the email is confirmed and to sign in; reset links say to open the link in the requesting browser or request a new one.
- Rebuilt the React bundle into the root pages (also ships the already-merged `domain_not_registrable` employer message). Built-page smoke test: login, cross-browser signup link, cross-browser reset link, home and employer login render with no page errors.
