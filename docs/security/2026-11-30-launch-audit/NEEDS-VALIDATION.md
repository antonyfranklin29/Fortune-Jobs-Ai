# Needs validation — no severity assigned

All plans use dummy fixtures in an approved OS sandbox or owner configuration review, never production probes.

## Existing employer listings may retain paid publication privileges after expiry

Fingerprint: `employer-entitlement-expiry-existing-listings`

Source reduces a company's allowance after paid-through expires but does not automatically remove excess existing public listings. The protected resource is the platform's paid company publication allowance, not confidential listing data. Approved grace/no-selection timing, deployment and reconciliation remain unobserved.

The latest active-limit function checks entitlement expiry, but catalogue visibility checks listing/organization eligibility without quota enforcement. The webhook only writes entitlement state. The service-only downgrade RPC is explicitly unscheduled and preserves rows when choices are absent or feeds exceed the allowance. Documented policy prohibits grandfathering, but unresolved grace and fallback decisions prevent asserting when a violation actually occurs.

Source trace:

- `migrations/pending/20261016_employer_submissions.sql:526` — Confirmed authentication, active company membership and reviewed content are required before the internal publisher accepts an employer-selected post.
- `supabase/functions/billing-webhook/index.ts:31` — Accepts a signed employer subscription update after verification and Stripe re-read.
- `supabase/functions/billing-webhook/index.ts:40` — Writes paid-through/status without reconciling excess listings.
- `migrations/pending/20261108_employer_work_email_verify.sql:31` — Expired paid-through returns the free allowance without changing prior public rows.
- `migrations/pending/20261016_employer_submissions.sql:911` — Separate unscheduled function returns selection_required without closure when choices are absent.
- `migrations/pending/20261017_employer_search_visibility.sql:19` — Open, otherwise eligible existing rows remain readable without an entitlement/quota predicate.

Blockers:

- No OS-enforced sandbox; no effective SQL chain or dummy-company expiry transition was executed.
- Actual migration definitions, paid activation and any external expiry reconciler are unobserved.
- Approved effective downgrade time, notice/grace and no-selection fallback are not established; an authorized grace period is not a demonstrated violation.

Local plan: In an approved isolated disposable database, use dummy principals and the maintained migration chain. Give a reviewer-confirmed company a paid entitlement and 16 open approved jobs closing after paid-through. Expire the entitlement without keep choices; inspect active_limit, anonymous visibility and downgrade selection_required. Repeat only with a small dummy eligible-feed set. No real jobs are touched. Test source is specification only and must not be presented as executed proof.

Owner configuration plan: Owner inspects effective migration definitions, paid-publishing state, approved notice/grace/no-selection policy and attached expiry reconciler, including feed jobs. Configuration review or isolated staging dummy records only; no real customer probes.

## Direct click RPC may bypass Jobg8 client admission

Fingerprint: `partner-click/anonymous-rpc-bypasses-jobg8-admission`

Visitor telemetry authority is intentional. The supported concern is bypassing the additional Jobg8 client-admission control on operator-owned telemetry through the direct RPC. Bot filtering, field validation, private tables and the global 300/minute ceiling remain effective. Possible effects are bounded false records and shared logging-budget consumption, not provider billing, application navigation, account access or catalogue mutation.

The shared security-definer logging RPC accepts caller-selected Jobg8 records under retained visitor grants. Its replacement keeps field/bot/global checks but neither requires service-authorized Jobg8 writes nor invokes client admission; the pending feed migration only adds a service grant.

Source trace:

- `migrations/20261122_partner_clicks.sql:40` — Grants anon/authenticated execute on direct click RPC.
- `migrations/20261122_partner_search_limits.sql:26` — Replaces the function body without revoking visitor grants.
- `migrations/20261122_partner_search_limits.sql:32` — Accepts caller-selected jobg8 without edge admission.
- `migrations/20261122_partner_search_limits.sql:38` — Limits all writes globally, not per client.
- `migrations/20261122_partner_search_limits.sql:43` — Persists caller-selected Jobg8 telemetry without admission proof.

Blockers:

- No OS-enforced sandbox is available for a bounded disposable SQL proof.
- Effective deployed grants, migration state and anonymous RPC exposure are unobserved.

Local plan: Inside an approved no-network disposable database sandbox, load the source migration chain with dummy roles. Exhaust one dummy client admission window, set a browser-like agent, then assume anon and invoke log_partner_click once with valid dummy Jobg8 fields. Observe only the boolean and one dummy row; stop. Never open an application URL. Test source is specification only and must not be presented as executed proof.

Owner configuration plan: Owner inspects effective function ACLs/definition and PostgREST schema exposure from administrative configuration, without invoking production logging.

## URL session import lacks browser sign-in binding

Fingerprint: `react/shared/supabase:implicit-url-session-unbound`

The committed implicit-flow client can import a valid account session from URL parameters without a login initiated by the receiving browser. A later explicit resume save could place that browser user's new document under the imported account. Browser acceptance, persistence and cross-principal mutation have not been demonstrated; this is not an account-takeover claim.

Persisted URL session detection leaves the committed SDK at implicit flow. Its /auth/v1/user check verifies the token owner but not the receiving browser's login intent. Exact destination allowlists and user-scoped writes do not supply that missing callback binding; the legacy helper shares this configuration.

Source trace:

- `assets/supabase-CxFd3KyJ.js:8` — Reads callback access_token, refresh_token and related fields from browser URL parameters.
- `react/src/shared/supabase.js:6` — Enables persisted URL session detection without overriding flowType.
- `assets/supabase-CxFd3KyJ.js:10` — Defaults to implicit callback handling and saves successful imported sessions.
- `assets/supabase-CxFd3KyJ.js:11` — Checks the supplied access token through /user but the implicit branch has no browser-issued state/PKCE verifier binding.
- `react/src/account/AuthPage.jsx:114` — Automatically navigates a session-bearing visitor to an approved profile destination.
- `react/src/account/ProfilePage.jsx:415` — After further user interaction, uploads under user.id and saves extracted text under that identity at line 417.

Blockers:

- No required OS-enforced sandbox is available; no target code, browser acceptance, navigation persistence or dummy resume mutation was executed.
- Deployed asset/config equivalence, external Auth callback policy and effective storage/profile permissions are unobserved.

Local plan: In an approved no-network, read-only-target, scratch-only sandbox with low resource/time limits, serve the committed app on isolated loopback using a local Auth/storage fixture. Account A has dummy tokens only. In clean browser B with no initiated login/verifier, open a fixture login URL carrying A tokens. Observe session identity and, only if imported, save one tiny dummy marker resume and inspect the fixture account A record; stop. Compare the same path with bound PKCE. Test source is specification only and must not be presented as executed proof.

Owner configuration plan: Owner compares deployed asset/config hashes and callback policy with reviewed source, using controlled dummy accounts in isolated staging only; no production identities or real resumes.
