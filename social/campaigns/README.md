# Role-search acquisition pilot — 2026-12-08

Purpose: give a reader a useful next action (a relevant search) instead of sending
every campaign to the homepage. This is a review draft, not a new live schedule.

## Prepared

- Three text campaigns: Machine Learning Engineer first, then Data Analyst and
  Software Engineer. Each includes a Threads caption and a career-center resource
  variant with a source-tagged search URL.
- `drafts.json` includes dated public catalogue evidence, with up to three recent
  examples per role. This is a sample, **not a total job count**. All experience
  levels are included; the career-center copy says so explicitly.
- Existing public catalogue validation and role title rules are reused. Closed,
  expired, future, older-than-30-day, unclassified and test listings are excluded.
  Jobg8 is explicitly excluded, preserving its January 4, 2027 release.
- The builder makes three bounded anonymous catalogue GETs, no provider/API
  ingestion calls, paid AI calls, customer reads or writes. No new dependency.

Run from the repository root:

```sh
node --test tests/acquisition-campaigns.mjs
node scripts/build-acquisition-campaigns.mjs
```

Each rebuild produces disabled drafts requiring fresh review. No automatic
rebuild workflow, cron, email or publishing activation is included.

## Make draft

Scenario: **DRAFT - Role search campaigns - approval required** (7361182)

<https://us2.make.com/2067270/scenarios/7361182/edit>

Cloned from the existing Threads publisher (7119304), with states not copied.
It is inactive. The HTTP source points at this branch's `social/campaigns/drafts.json`
on raw.githubusercontent.com. An explicit false filter (`DRAFT` equals `APPROVED`) between
JSON parsing and the token-store read blocks all publishing, including Run once.
The existing daily publishers, token renewal and unsaved Reel draft were not edited.

This clone is a preparation scaffold. Before any release:

1. Review the captions and rebuild the evidence if older than seven days.
2. Pin the HTTP source to the reviewed commit, parse its shape, and use TEXT-only
   Threads containers. The original clone's image mapping is not suitable for
   these text-only campaigns. Never reuse it blindly with this feed.
3. Replace the calendar-modulo rotation with a finite approved queue; persist
   each campaign ID after success, prevent duplicate publishes/retry duplicates,
   and skip unapproved or expired entries. The pilot must stop after three posts.
4. Validate using mocked publish responses first. Franklin approves the actual
   captions, three-post cadence and activation before the publishing block changes.
5. Use the career-center variants only with the existing approved outreach path
   and its suppression list. No new recipients or duplicate outreach automation.

No production feed or caption rotation was changed. No publisher was run.
Existing successful Threads history shows six Make credits per ordinary post;
the new queue's final cost is unknown until its exact modules are validated.
Do not spend credits just to exhaust the allowance.

## How we judge it

First-party source tracking already accepts `threads/social/weekly_jobs` and
`career_center/email/career_centers`. Compare relevant visits, searches, signups
and saved jobs for these links. GA4 sees only opted-in traffic, so a missing GA
event is not proof of no visit. These drafts have not produced acquisition results.

The next non-social candidate is an approved university/career-center resource
distribution flow using these role-specific links and existing outreach controls.
Opt-in job alerts already exist; do not rebuild them in Make merely to use credits.
