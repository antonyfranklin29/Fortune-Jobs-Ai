# Handoff to Codex — Dec 20, 2026 (Claude → Codex for the rest of the week)

Franklin is moving day-to-day work to Codex for the rest of this week. This file is the full state as of Sun Dec 20, 12:30 PM ET. Read it all before starting.

## 1. Standing rules (Franklin's, still in force)
- No production merge/deploy, migration, cron change, payment, refund, email send, social post or delete without Franklin's explicit approval in his own words. Reading, checking, drafting and opening PRs are fine.
- Email: always reply in the existing thread (reply-all). Never start a new email to someone who wrote to us.
- Never type or reveal passwords, keys, tokens, card or bank numbers. The Jobg8 feed credentials (in the Nov 25 Jobg8 email) must never be repeated anywhere.
- The repo is public: no secrets, private emails or user emails in it.
- No paid tools; no OpenSEO credits (Search Console reads are free).
- No JobPosting markup. No forced indexing requests.
- Do not expand the campus permission pilot (paused Dec 21 – Jan 4).
- No ad plans yet (Franklin, Dec 20). PR #76 (Meta ads prep) is parked: there is no Meta ad account.
- Brand: call it a "job portal"; never "straight from employers"; no fake testimonials; no total job count in copy.
- OPT/immigration copy must say "general information, not legal advice, confirm with your DSO"; never claim a job guarantees sponsorship.
- Verify every claim before giving Franklin a draft. One page / one change at a time; no mass edits.

## 2. Shipped since your Dec 19 work
| PR | What | Status |
|---|---|---|
| #90–#94 | FAQ pages: Denver SE, Texas SE, entry-level Data Analyst, Phoenix DA, Maryland DA (your builds, Claude reviewed) | Live |
| #95 | FAQ: Registered Nurse, California (built by Claude while the laptop was offline) | Live — **please review it** |
| #96 | Header bar changed to brand navy #10243b (white links, gold Find Jobs pill) on home / Find Jobs / results | Live |
| #97 | Phone menu: three-line button → navy side drawer with Find Jobs, AI Studio, Saved Jobs, Employers, Sign in/My profile | Live |
| #98 | "Resume Studio" renamed **AI Studio** → new page `/ai-studio.html` | Live |

### AI Studio (#98) details
- Files: `react/src/studio/AiStudioPage.jsx`, `react/src/studio/studio.css`, `react/src/ai-studio-entry.jsx`, `react/ai-studio.html`; registered in `vite.config.js`, `scripts/check-dist.cjs` (17 pages), `scripts/seo.cjs`.
- Sections: resume tools (links to resume builder + ATS score); "Tools for any job" (paste title/company/description ≥200 chars → existing `AiJobTools` with new `standalone` prop: no tracker save, copy/download only); skill gap plan (`SkillGap`).
- Franklin's choices: no new AI tools yet; same AI limits as today (free daily allowance, Pro higher).
- Not yet in `sitemap.xml` (add only with Franklin's okay).
- Info pages (About, Contact, Privacy, Terms) still use the old white header — Franklin said leave them unless he asks.

### Publishing pattern (how site changes go live)
Source change in `react/src` → `cd react && npx vitest run && npm run build` → copy `react/dist/*.html` that exist at the site root (plus any new page) and new files from `react/dist/assets/` into the root → one PR → Franklin approves → squash-merge → GitHub Pages deploys from main.

## 3. SEO FAQ experiment (Franklin's method)
- Mine Search Console long-tail (4+ word) queries → one-page FAQ from Franklin's own interview answers, audit-first, his okay at every stage.
- Six pages done; baselines and change dates in `docs/ops/seo-faq-experiments.md`; approved texts in `docs/ops/*-faq-approved-2026-12-19.md`.
- First fair measurement week: Dec 23–29. **Do not add more FAQ pages until they're judged (around Jan 5).**
- Tests: `node --test tests/seo-editorial.mjs`, `npm run test:seo-priority`.

## 4. Open work for Codex this week
1. **Jobg8 go-live Jan 4.** Jobg8 jobs (≈19.5k) are hidden (`closed_at` set) until Jan 4. Prepare a PR in advance that unhides them on Jan 4. Do not merge without Franklin's approval. Jobg8 (Shelley) confirmed she will switch the feed live first thing Jan 4; their office is closed Dec 24 – Jan 4. No separate email to her — a one-line go-live confirmation goes inside her Dec 23 holiday greeting.
2. **Fix the 32 pre-existing root `npm test` failures** (Quick Match / Live Search) as a separate PR. They fail identically on main and every PR.
3. **Close superseded PR #83** (ask Franklin first).
4. **Review PR #95** (RN California FAQ) for accuracy vs `docs/ops/rn-california-faq-approved-2026-12-19.md`.
5. Decisions still waiting on Franklin: keep or close PR #76; a title test on 3 pages; the GitHub repo "About" website link; the Facebook group "USA Jobs for OPT/CPT/H4EAD/L2" needs Franklin to accept its rules.

## 5. Scheduled tasks (run by Claude on Franklin's account)
These keep firing unless Franklin pauses them in Claude:
- **Dec 23, 10:00 AM ET — holiday greeting emails** (flyer approved): ~12 site users, 4 job-feed partners (Jobg8, WhatJobs, Joveo, NLx) in-thread, 6 career centers that replied, in-thread. Jobg8's greeting carries the Jan 4 go-live line.
- Weekly SEO report — Mondays ~10:13 AM ET (now includes the 6 FAQ pages).
- Facebook group rotation (Telegram invite post) — every 3 days, next Dec 22.
- Nightly 11 PM report / checkpoint; hourly uptime check.
- University outreach — paused Dec 21 – Jan 4. Campus pilot: 10 of 30 attempts, 9 delivered, American University bounced, 0 opt-ins.
- Later: Lewis email Jan 12; "FJA difference" series Dec 30.

## 6. Numbers (Dec 19–20)
- 35 users, 1 Pro. Open jobs ~49.9k (Jobg8 hidden).
- Search Console Dec 8–14: 1 click / 963 impressions; Dec 15–19 (partial): 3 clicks / 430; average position improving (~16–20).

## 7. What Codex should reply to Franklin with first
A short list of what it already knew (last thing it remembers working on) and any gaps or questions about this file.
