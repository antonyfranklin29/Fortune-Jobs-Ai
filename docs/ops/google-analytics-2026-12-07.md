# Google Analytics collection repair — December 7, 2026

Prepared on a branch. Not deployed. No Google settings, tags, permissions,
credentials, source budgets, Make scenarios or billing functions were changed.

## Confirmed cause and intended behavior

Read-only dashboard evidence: the existing Fortune Jobs Ai GA4 web stream
`16502021524`, measurement ID `G-E4H3FE0NH9`, reports no data in the last 48 hours.
The inspected live homepage has no Google tag. The newer Tag Manager container
`GTM-PJF3XN67` is empty. Its GoDaddy instructions do not apply to this GitHub
Pages-hosted website. A previously displayed container ID is different; do not
add both or delete either as part of this repair.

Use the existing GA4 stream directly, with no additional GTM container. Every
existing root React page and generated job/salary page loads source-tracking.js;
it now loads a small same-origin consent helper. Only allowlisted public pages
offer optional analytics. No Google tag/request/cookie is initiated by this
helper before a visitor explicitly allows it. Decline, inaccessible storage,
GPC, DNT, sensitive/account/tool/callback URLs and local previews do not load it.
The optional analytics panel has equal allow/decline controls and a persistent
preferences button; declining never blocks the job portal.

After consent, send one manually controlled page_view per document. The page
URL has no query/fragment; the title is generic; referrers are known-domain roots;
campaigns have a fixed vocabulary. Resume text, searches, email, account IDs,
profile fields, payment identifiers and partner links are not event parameters.
Google still receives technical information when its tag loads, as the policy
and choice explain. Consent and cookies last up to 90 days; withdrawal disables
the loaded GA tag and clears this site's _ga cookies, even if storage writes fail.

This is acquisition/page measurement only. It does NOT claim to implement or
verify signup/save/match/returning-user/Pro conversion events, social follower
counts, platform reach or Search Console integration. Those are separate steps
in the reporting plan. Existing first-party funnel/source attribution stays intact.
Missing referrers are not proven direct human visits, and analytics users are not
verified genuine accounts.

## Release gates (Franklin approves; no production action yet)

1. Review this PR and the optional Google Analytics privacy-policy addition.
2. In THIS stream, disable ALL Enhanced Measurement before publishing code,
   including browser-history page views, site search, form interactions,
   outbound clicks, scrolls, video events and downloads. Confirm saved state.
   `send_page_view:false` alone does not disable enhanced history events. These
   automatic collectors otherwise bypass our sanitized event contract.
3. Use the normal reviewed React export/release process to ship the built policy
   and helper together. Do not merge only source-tracking.js into live root while
   leaving the published policy unchanged. Built output must include the new
   google-analytics.js asset, source-tracking.js, privacy HTML and new info bundle.
   Existing SEO pages already reference the helper; no sitemap rebuild is needed.
4. With explicit approval for one marked diagnostic visit, verify decline makes
   no Google requests, opt-in sends exactly one sanitized page_view to THIS stream,
   withdrawal disables further events, sensitive URLs do not load Google, and GA
   Realtime receives the diagnostic. Do not enter a real resume, send email or buy
   a subscription. Report the diagnostic as test traffic, not a new customer.
5. Recheck the data-collection status after processing. Do not claim production
   collection works until the incoming event is observed. Historical missing
   GA events cannot be reconstructed by this tag.

## Tests

`cd react && npm test -- src/shared/googleAnalytics.test.js src/info/tests/parity.test.jsx`
checks consent, opt-out, sensitive paths, sanitized values, campaign allowlisting,
expiration, withdrawal/storage failure, keyboard access and policy parity.

`node --test tests/source-tracking.cjs` checks attribution, immutable WhatJobs
URLs, Jobg8 URL handling and bounded anonymous logging using local PGlite.

`cd react && npm test` and `npm run build` cover the current React suite and
16 exported pages. Build checks require both analytics helper assets. No Google
network requests, production credentials or real auth/email/payment writes are
used by these tests. Final command results are recorded in the PR description.

## References

- https://developers.google.com/analytics/devguides/collection/ga4/views
- https://developers.google.com/analytics/devguides/collection/ga4/reference/config
- https://support.google.com/analytics/answer/9216061
- https://support.google.com/analytics/answer/6366371

## Approved release preparation

Franklin explicitly approved PR61 activation on December7, including automatic
measurement off, release and one marked diagnostic visit. Confirmed the GA4
Enhanced Measurement switch is off after its Turn off confirmation. The existing
property setup was completed to reach Realtime; no new property was created.
Exported only privacy.html and its two new referenced JS assets from the verified
React build; seven reachable assets verified, existing assets retained. Other
application entry HTML/bundles are untouched. The consent helper and shared loader
are released in the same PR. Final merge/deployment and observed diagnostic
results are recorded in the PR release comment after verification.

## Initial live diagnostic and bootstrap follow-up

The approved PR61 release was merged as 6c27f289 and GitHub Pages deployed it.
Public helper/policy assets matched approved bytes. Decline kept the external
Google tag absent; opt-in loaded the correct stream. Realtime then reported one
test browser and TWO page views on /about.html: one original document title and
one sanitized title. These are diagnostic views, not two customers. Consent was
withdrawn and the diagnostic closed. No additional customer action was performed.

The follow-up installs Google's documented global gtag bootstrap and safe global
defaults (including send_page_view:false) before the SDK request, retaining
target-specific defaults and the single manual event. A versioned same-origin
helper URL avoids the earlier helper cache. Unit tests verify ordering but cannot
prove Google SDK behavior. Independent review found no blocker, explicitly
conditional on a corrected marked live test proving a single sanitized view.
The cause of the initial automatic view is not established by unit tests.
