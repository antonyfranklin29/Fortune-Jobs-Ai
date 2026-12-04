# Unrequested verification email burst — December 3, 2026

## Evidence and limits

Franklin reported repeated confirmation emails around 22:52–22:53 ET and says
he did not create the accounts. Read-only Supabase Users shows ten separate
`info+1` through `info+10@fortunejobsai.com` email accounts, with sample display
names. The last was created and requested confirmation at 22:53:56 ET
(2026-12-04T03:53:56Z). Its verification event is at 22:54:43 ET, with no
last-sign-in shown. The signup log refers to `/login.html?next=index.html`.
This establishes distinct signup requests; it does not establish who made them.
The emails are not evidence of an account takeover. Do not open or reuse the
verification token from the user's screenshot.

The source signup handler calls Auth only on form submission and contains no
automatic signup/resend loop. Claude reports that its current conversation did
not create these accounts. No sender attribution has been confirmed.

Live settings observed: CAPTCHA disabled; minimum interval 60 seconds per user;
sign-in/sign-up IP limit 30 requests per five minutes. Per-user email intervals
do not combine different plus-address aliases into a single inbox quota.

No email was sent, no account was deleted/banned/confirmed, and no production
setting was changed during investigation. No private IPs, passwords, tokens or
credentials are retained here.

## Prepared fix

`AuthPage.jsx` supports a Cloudflare Turnstile challenge for password signin,
signup and password-recovery requests. A fresh token is passed to Supabase,
cleared on every attempt and mode change, and renewed after errors. Challenges
fail closed with a manual retry if blocked or unavailable. A synchronous ref
also prevents duplicate same-tick form submissions. Google OAuth and completing
an authenticated password reset are unchanged.

The PUBLIC `FJ_CONFIG.authCaptchaSiteKey` is now prepared in this branch and
`authCaptchaRequired` fails closed if that key is lost. The secret must never go
in source, PR text, chat, screenshots or browser URLs. Browser-only CAPTCHA is
insufficient: enable matching server-side verification in Supabase too.

## Coordinated activation (pending approval)

1. Create a free Managed Turnstile widget restricted to `fortunejobsai.com` and
   `www.fortunejobsai.com`. Use separate nonproduction keys for staging.
2. Put only its public site key in `config.js` as `authCaptchaSiteKey`. Ensure
   any CSP allows the documented Cloudflare challenge script/frame origins;
   do not weaken unrelated directives. Review privacy disclosure.
3. Run the mock regression tests and build in an isolated CI/staging environment.
   Do not use real email addresses or production signup calls in tests. Local
   Supabase Mailpit is the appropriate sink for future delivery testing.
4. Release the rebuilt React account pages and public config, verify widget
   rendering without submitting signup, then immediately enable Turnstile in
   Supabase Auth > Attack Protection using the matching secret transferred
   directly from Cloudflare. Never enable server verification before the
   compatible frontend is available: that would block legitimate signin.
5. Validate token-required rejection and normal auth with synthetic accounts in
   staging. Any production delivery test requires separate approval. Read live
   logs for subsequent unwanted requests rather than triggering more mail.

Franklin approved free widget creation, direct secret transfer and coordinated
activation after validation. The Managed widget "Fortune Jobs AI Auth" is now
created, limited to `fortunejobsai.com` and `www.fortunejobsai.com`, with
pre-clearance disabled. The secret has not been transferred or committed.

Claude independently reviewed f9177eea source, including one-use token handling,
cleanup, expiry/error states and the synchronous submit lock. Its suggestions to
enforce server-side verification and fail closed if required configuration is
missing are addressed by the activation gate and `authCaptchaRequired`.

Neither workspace provides the security-audit skill's full runtime sandbox.
Franklin explicitly approved an exception for normal secret-free GitHub Actions
validation with mock Auth. `.github/workflows/auth-protection-check.yml` runs
only mock account tests plus the static build on a hosted runner, without
production secrets, persisted checkout credentials or auth-delivery calls.
Validation for source 73dde2dc passed: the 20 mock authentication tests, four
informational-page parity tests and static build in
[Auth protection checks](https://github.com/antonyfranklin29/Fortune-Jobs-Ai/actions/runs/47265517551).
The full React suite and build also passed in
[React migration checks](https://github.com/antonyfranklin29/Fortune-Jobs-Ai/actions/runs/47265517262).
The root release HTML/assets are copied from that validated build artifact;
historical hashed assets are retained for already-open pages. Generated
Supabase vendor code includes its upstream whitespace; handwritten source
passes whitespace checks. Earlier skipped CI is not a passing result.

## Rollback and residual risks

If legitimate signin breaks, disable server CAPTCHA first and then remove the
public site key/revert the frontend. Existing verification and email delivery
must remain enabled. No database migration or data cleanup is required.

CAPTCHA reduces automated abuse; it does not guarantee zero unwanted emails from
humans or solved challenges. Keep provider/IP limits enabled. Do not globally
strip plus tags, block all plus-address users, disable confirmations, or suppress
every Fortune Jobs AI email to mask the problem. Deleting the ten accounts is
not a prevention mechanism and would destroy investigation evidence.

References: [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha),
[Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits),
[local Mailpit](https://supabase.com/docs/guides/auth/testing-auth-flows).
