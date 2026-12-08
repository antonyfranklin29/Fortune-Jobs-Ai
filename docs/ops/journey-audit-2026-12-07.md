# Product journey audit — December 7, 2026

Owners: Codex (search, implementation, tests) and Claude (independent copy/intent
review). Base: latest fetched main `71a36e48`. PR #58 (audit/shared skill) and
PR #59 (bounded ML coverage priority) are open, unmerged and unapplied. Their
work is not duplicated here. Jobg8 remains hidden for January 4, 2027; a read-only
check found zero open public Jobg8 rows. Source budgets/settings are unchanged.

## Scope and evidence

Public UI checks used a signed-out in-app browser at 1440×900 and 390×844.
No signup/login submission, save to a signed-in account, AI generation, Apply
request, checkout, email or production data/configuration write was performed.
Ordinary page telemetry may include audit visits; it cannot establish real users.
Stateful account, tracker, resume and subscription behavior was tested with existing
mocked React services. This is not a completed production purchase or email drill.

The desktop SEO entry was `/jobs/entry-level/software-engineer/virginia/`.
Its Find jobs link opens the general search rather than carrying role/state/level.
Public result observations (December 7, before the patch):

| Viewport | Search | Experience | Result |
|---|---|---|---|
| Desktop | Data Analyst, New York NY | Any | 10 shown |
| Desktop | Data Analyst, New York NY | Entry level | Empty |
| Phone | Software Engineer, Virginia | Entry level | Empty |
| Phone | Software Engineer, Virginia | Any | 10 shown, including a junior role |
| Phone | Machine Learning Engineer, California | Any | 6 shown |
| Phone | Machine Learning Engineer, California | Entry level | Empty; no contrary evidence |

Phone job selection opened an accessible detail dialog. The inspected ML listing
was from Ashby and its Apply href was an Ashby company-board URL; we did not
open it or claim its application form works. The no-profile match panel displayed
"Add your resume" without inventing a score. Signed-out Save opened signup with
the current search in `next`; it did not save a job. No horizontal overflow was
observed on the inspected phone result/detail states.

Read-only production evidence at 21:21–21:22 UTC distinguishes stored rows from
public results. Recent open rows for SE/VA, DA/NY and ML/CA were 41, 40 and 39;
early-career title mentions were 2, 3 and 0 (a rough text check, not eligible-job
counts). A separate bounded candidate replay used the same live rows with the
main/modified shared matcher: SE/VA Entry level **0→1**, DA/NY **0→1**, ML/CA
**0→0**. This proves filter behavior on that cohort, not a deployed UI result or
an exhaustive count. No provider calls were made.

## Shared findings, reconciled against source

| Problem | Evidence | User impact | Proposed fix | Owner | Verification |
|---|---|---|---|---|---|
| **Confirmed: readable filter labels do not match internal codes** | Form sends Entry level / Associate / Mid-Senior level; matcher expects entry / associate / mid_senior. On-site becomes "on site" while evidence uses onsite. Live SE/VA entry search empty despite a junior result without that filter. | Relevant jobs disappear; visitors conclude the catalogue is empty. | Normalize supported labels/codes at the comparison boundary, retaining unknown-value rejection and listing evidence. | Codex; Claude independent review | Fixed on this branch; 4 catalogue regressions plus 2 root accuracy cases; live-cohort replay 0→1 for two searches. Not deployed. |
| **Confirmed: SEO discovery loses search context and freshness differs** | VA SEO snapshot says Dec 4 and includes October postings; its Find jobs link is generic. Quick Match excludes most imports older than 30 days. | A useful-looking organic entry can lead to a different or empty search; visitors must re-enter role/place/level. | In a subsequent small PR, add a contextual live-search CTA and explain snapshot vs recent-search scope. Review freshness at source; do not label older jobs dead without evidence. | Codex implementation, Claude copy | Public UI and source confirmed; follow-up must test identical role/state/level and date rules. |
| **Confirmed: raw coordinate text and uneven source labels on SEO cards** | RN Pennsylvania raw HTML contains 13 coordinate strings; VA Lever card has no visible source label while Adzuna cards do. | Location looks unfinished; source provenance is less clear on organic entry pages. | Reuse existing city/state formatting and consistent truthful source labels; preserve partner URLs/text. | Codex; Claude editorial review | Both reviewers found display issues; Codex separately counted raw coordinate strings. Follow-up rendering tests needed. |
| **Potential upgrade friction, not a proven billing failure** | Pro offer appears beneath 6 ML matches and promotes 50+ results per search. Current limits are 10 free / up to 100 Pro, subject to available matches. | Can imply payment creates more relevant vacancies than the catalogue has. | Clarify result limits vs available matches and emphasize useful benefits; do not change price, entitlements or Stripe settings. | Claude copy, Codex review | Public UI and `ProCard`/billing source inspected. Existing mocked subscription tests pass; live checkout untested. |
| **Confirmed measurement gaps/contamination risk** | Funnel schema covers landing/search/signup/Pro, not a durable returning-person or saved-job attribution funnel. Account confirmation and known test/abuse patterns differ from raw account totals. | Conversion claims and product decisions could be misleading. | Define qualified cohorts, audit traffic exclusions and consent limitations; connect saved/returning measurements only in a reviewed follow-up. | Codex measurement, Claude reporting | Dated aggregate read-only queries; private metrics retained outside public PR. Actual genuine users, all visits and returning people remain unknown. |
| **Confirmed test-suite maintenance debt** | 31 historical failures reproduced in a 61-test subset: missing old inline functions/HTML assumptions following React migration. | Red checks obscure real regressions; passing component tests alone missed the label/code contract. | Replace legacy harness assertions with behavior coverage of current modules, ordered by search/auth/resume impact; do not delete tests to make CI green. | Codex; Claude review | 30 passed / 31 failed in that subset; current React baseline 217/217. This PR adds the missing contract regressions. |
| **Production stateful completion remains unverified** | No authorized write test in this audit; saved-job and first-touch event rows are not proof of completed human journeys. Welcome provider records are not inbox-delivery proof. | Save/return, email delivery and payment completion still need release evidence. | Use isolated mocks now; agree a controlled staging/manual drill on Franklin's laptop before any live writes/emails/payments. | Both, Franklin for required manual action | Auth, ProfilePage tracker, ResumeSearchPage, MatchPanel and ProCard mocked suites pass. No live delivery/purchase claim. |
| **Duplicate candidates need investigation, not bulk deletion** | Three roles have 470 groups sharing title/company/location; zero repeated exact Apply URL groups. Older open postings exceed Quick Match's 30-day window. | Some repeated vacancies or stale-source records may reduce confidence, but identical titles can be separate requisitions. | Compare listing IDs/source dates/URLs, then improve public dedup/freshness conservatively. | Codex coverage; Claude source review | Aggregate only; not 470 proven duplicate jobs. No catalogue rows changed. ML refresh allocation already prepared in #59. |

### Reconciled non-defects

Claude initially flagged 8 vs 10 VA cards as a count error. Reconciliation found
**8 non-internship jobs plus 2 cards explicitly labelled Internship**, intentionally
excluded from the count in PR #48. It is not a proven count bug. Stronger grouping
may help, but do not change counts or remove valid cards to match that allegation.
The RN page's "Entry-level" chip is a link to a separate entry-level page, not a
claim all RN jobs qualify. Employer concentration is a catalogue limitation, not
automatically a false count. These observations are not ranked as confirmed bugs.

## Existing failure triage by user impact

| Current failing legacy file | Cases | Impact area / present evidence |
|---|---:|---|
| search-speed.cjs | 20 | Highest test-maintenance priority: search timeout, polling, freshness and guest-profile contracts; harness cannot find old inline `readSearchRows`. Current catalogue/liveSearch React tests cover some of these behaviors, not a complete equivalence claim. |
| resume-matching.cjs | 3 | Resume/privacy/save-error assertions reference removed inline page code. Keep actual extraction/matching checks; migrate save rollback coverage rather than assuming it is broken or proven safe. |
| location-regions.cjs | 3 | Old getFilters/quickMatchUrl extraction fails; current state/city catalogue and SearchForm tests are the maintained path. |
| live-search-release-guard.cjs | 2 | Old HTML switches are absent after migration. Rewrite against current gateway module; no paid/live provider test performed. |
| guest-resume.cjs | 1 | Old inline navigation assertion, while current ResumeSearchPage tests pass. |
| employer-login.cjs / employer-submissions.mjs | 2 | Legacy markup/script-entry assumptions; keep separate from seeker-journey completion. |

## Top three fixes and this week's queue

1. **Today, Mon Dec 7:** release-review the small filter normalization PR after
   Claude's independent review. No production release is authorized by this report.
2. **Tue–Wed Dec 8–9:** improve SEO-to-search continuity/freshness and coordinate/
   source display on the eight evidence-selected pages. ML coverage #59 stays a
   separate budget-preserving approval. Do not duplicate #58/#59 or mass-noindex.
3. **Thu–Fri Dec 10–11:** verify match/salary/source honesty, account/email/billing
   error paths and define measurable qualified/returning-user cohorts. Stage any
   approved stateful drill; keep unknown measurements explicit.

**Sat–Sun Dec 12–13:** regression checks, equivalent-window outcome review and
the next prioritized work list. Distribution remains drafts until approved.
This is a sequenced work queue, not a newly installed unattended automation.
Franklin's existing 7 PM laptop checklist holds sign-in and release dependencies.

## Tests and release boundary

- Existing React baseline: `npm.cmd test -- --reporter=json --outputFile=../journey-react-baseline-1207.json`
  — **217 passed, 0 failed**.
- After fix: same command with `journey-react-fixed-1207.json` — **221 passed, 0 failed**.
  Includes mocked signup/login/Turnstile errors, save-return helpers, tracker
  stage/note writes and write-error retention, optional resume matching, Pro
  visibility/terms/expiry and partner URL/source checks.
- `node --test tests/search-accuracy.cjs` — **11 passed, 0 failed**.
- Selected legacy files listed above — **61 tests, 30 passed, 31 failed**, all
  the same failure locations as the historical main log. No full root pass claim.
- `npm.cmd run build` in `react/` — succeeded; **16 built pages/assets verified**.
  Existing docx/buffer browser-externalization warning remains; not a new result
  from this filter change. No generated bundles are copied to the published root.
- `git diff --check` — clean before commit.

The first hosted check for `0a683003` passed all 221 assertions but failed on
three unhandled `window is not defined` errors during JobViews test teardown.
The display tests were starting real asynchronous material/auth context work and
did not explicitly clean up their roots. The test fixture now supplies a mocked
material context, unmounts each render and drains pending React work. No error
suppression or production behavior change is used to hide the failure. The hosted
check must be rerun on the amended head before reporting CI as passed.

No production writes, migrations, schedules, secrets, merges, deployments, emails,
public social posts or paid research/provider/AI calls. After release approval,
the normal React export/deployment is required for bundled pages to receive this
source fix. Then verify the same searches publicly; do not call it already live.
