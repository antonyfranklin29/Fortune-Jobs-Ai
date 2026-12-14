# Meta ads test prep — January 2027 (prepared Dec 14 2026)

Status: **prep only.** Nothing is deployed, no Pixel is live, no ad is created or paid for.
Franklin creates the Pixel, approves every deploy, and does all spending.

Test plan (Franklin, Nov 17): ~$10/day for 2 weeks in early January, U.S., ages 20–28,
interests: job search, internships, technology. Budget ≈ $140.

## 1. Meta Pixel + events (build for Codex, ship only after approval)

Franklin: create the Pixel in Meta Events Manager (Business Suite is on his personal profile),
then send the **Pixel ID** (a public number, not a secret).

Build on a branch, following the existing consent pattern in `google-analytics.js`:
- New `meta-pixel.js`, loaded the same way. It is a **no-op until a Pixel ID is set** and the visitor
  explicitly allows advertising measurement. The current consent panel only names Google Analytics,
  so add a separate advertising choice; declining must never block the portal.
- Same exclusions as GA: no loading on account, tool, callback or private pages, under GPC or DNT,
  on local previews, or with blocked storage. No query strings, search text, resume text, email,
  user IDs or payment identifiers in any event (no advanced matching).
- Events: `PageView` on allow-listed public pages; `CompleteRegistration` once after a new account
  is created; `Subscribe` once when a live Pro subscription activates (value = the plan actually bought: 9.99 monthly or 99 yearly, USD; a no-card trial is NOT a Subscribe). Never on
  test-mode payments. Dedupe so a reload does not fire again.
- The Conversions API is optional and **not** in the first version: it needs a server token, which
  is a secret change requiring approval.
- Tests: no Meta request before consent; decline stays local; GPC/DNT block it; each event fires
  once; no PII in the payload.

Also needed: `google-analytics.js` allows only a fixed campaign vocabulary. Add `utm_medium=paid`
and `utm_campaign=meta_test_jan27` so ad visits aren't lumped with organic social.
Ad URL: `https://fortunejobsai.com/?utm_source=facebook&utm_medium=paid&utm_campaign=meta_test_jan27`
(Instagram placements: `utm_source=instagram`).

## 2. Privacy policy

The current policy says "third-party pixels are not part of this funnel record", so it **must
change before the Pixel ships**. `react/src/info/tests/parity.test.jsx` requires
`InfoPages.jsx` and `react/src/info/tests/legacy/privacy.html` to match word for word, so update
both together, along with the policy's "Updated" date. Draft paragraph (needs Franklin's OK):

> **Optional advertising measurement.** If you allow it, our public pages load the Meta Pixel so we
> can see whether our Facebook and Instagram ads lead to account sign-ups and Pro subscriptions.
> Meta receives technical information such as your IP address, browser details and the page you
> visited, and processes it under its own privacy policy. We do not send Meta your search text,
> resume, email address, account ID or payment details. The Pixel does not load until you allow it,
> or when Global Privacy Control or Do Not Track is on, and you can change your choice at any time
> from the preferences button.

Also change the first-party measurement sentence to: "Search text, resume content and IP addresses
are not part of this funnel record."

## 3. Break-even (max cost per signup)

Pro is $9.99/month. After Stripe's fee (~2.9% + $0.30) that's about **$9.40 net per month**.

| Avg months a Pro user stays | Net value per Pro | Max cost per signup at 3% → Pro | at 5% → Pro |
|---|---|---|---|
| 2 | $18.80 | $0.56 | $0.94 |
| 3 | $28.20 | $0.85 | $1.41 |
| 4 | $37.60 | $1.13 | $1.88 |

Working target: **≤ $1.00 per signup** (3 months retained, 3.5% convert).
At $140 total that's ~140 signups and ~5 Pro. Retention and conversion are assumptions:
only 1 live Pro user exists today, so judge the test on cost per signup first.
Stop rule: after ~$50 spent, pause if the cost per signup is above $2.

## 4. Landing page + creatives

Landing page: the home page h1 is "Free AI job search and ATS resume score" and the meta description
says it's free, which matches the ad promise. Gaps to fix before ads:
- The paid-campaign tags above.
- The Pixel consent choice.
- The signup event.
- A mobile check of the home page.

Use the home page, not a results page.

Three creatives from the "What makes FJA different" series. All claims are true today; never say
"straight from employers".
1. **Visa filter**. Visual: a results screenshot with the sponsorship/OPT badge.
   "International student? Filter for jobs that mention visa sponsorship or OPT. Free on Fortune Jobs AI."
2. **Free ATS score**. Visual: the resume score screen.
   "Will your resume pass the ATS? Get a free score and fixes in under a minute."
3. **AI match**. Visual: ranked results with match reasons.
   "Upload your resume once. See 40,000+ open jobs ranked by how well you fit."
   (The count was 40,070 on Dec 13; recheck before launch and round down.)
CTA: "Sign up" / "Learn more". Max 5 hashtags if organic copy is reused.

## 5. Meta "Super Burst" (Franklin, Nov 23: add to prep)

Findings, checked Dec 14 2026 (web sources below; Franklin's Ads Manager not checked):
- **How it's bought:** Super Burst is planned in Reach Planner as a reserved (non-auction) buy for
  chosen dates. Agencies report booking through Meta's sales team. No source confirms self-serve.
- **Price:** no published minimum or price. It's premium and CPM-style, and one agency suggests it
  fits brands spending mid-five figures a month on Meta.
- **Rollout:** announced Oct 15 2026, rolling out in phases toward general availability. Not every
  account sees it.
- **Objective:** awareness/reach, not signups or sales.

Recommendation: **not for the $10/day test.** Reconsider later for a dated moment (the Jan–Feb
new-grad hiring rush, spring career-fair week, May graduation, or a big launch) once the test has
proven a cost per signup and there is a real awareness budget.

Sources:
- https://ppc.land/meta-sells-brands-3-to-24-hour-ad-windows-that-shut-out-category-rivals/
- https://topgrowthmarketing.com/meta-ads-super-burst/
- https://www.mediapost.com/publications/article/418823/meta-unveils-ad-placements-for-cultural-moments.html

## Franklin's to-do
1. Create the Pixel in Events Manager and send the Pixel ID.
2. Approve (or edit) the privacy paragraph in section 2.
3. Optional: check whether "Super Burst" shows in Reach Planner in your Ads Manager.
After that, Codex builds the Pixel PR, Claude reviews it, and nothing ships until you say so.
