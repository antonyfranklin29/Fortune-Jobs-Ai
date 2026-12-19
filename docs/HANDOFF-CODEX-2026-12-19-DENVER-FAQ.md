# Handoff to Codex — Denver FAQ fact-check (Dec 19 2026)

Franklin adopted a new SEO method on Dec 19: mine Search Console long-tail (4+ word) queries and turn them into a FAQ on ONE page at a time, audit-first, with his okay at every stage. Page chosen (Franklin: "Ok denver"): **/jobs/software-engineer/denver-co/** — 23 of its 26 long-tail impressions sit at positions 22–30 (Search Console, Sep 16–Dec 16 2026), queries like "software engineer jobs in denver", "software developer jobs denver", "colorado software engineer jobs".

## Your task now: FACT-CHECK ONLY (read-only, no code changes, no PR yet)
FAQ answers will come from Franklin's own words. Your job is to give him verified product facts he can confirm or correct. For each question, answer from the code and the live site, cite the file/line or URL you checked, and mark anything you cannot verify as "unverified". Do not invent claims, prices, limits or job counts.

1. How does a job seeker find software engineer jobs in Denver on Fortune Jobs AI? (entry points: homepage search, /jobs/software-engineer/denver-co/, Quick Match vs Live Search; does resume upload / AI matching change results; which filters exist and which actually work — note the known Remote-case and ignored experience filter issues.)
2. Does a "software engineer" search also return "software developer" titles (in Quick Match and on the generated page)? What matching rule decides it?
3. Can a user search all of Colorado, not just Denver? Which pages/filters do that (e.g. /jobs/software-engineer/colorado/ exists?), and how does location matching work?
4. What is free vs Pro today (results per search, AI actions, trial/annual from #77)? Exact current wording on the site.
5. How does applying work (apply link → original posting on the employer's or partner's site; never "straight from employers"), and how often are listings refreshed / closed jobs removed?

Also list the page's current auto-generated FAQ (4 questions) so the new FAQ does not duplicate them, and confirm the per-page editorial mechanism (jobs/editorial.mjs PRIORITY_PAGES / FOCUS_GUIDANCE) is the right place to add a hand-written FAQ for this one URL only.

## Rules
- Brand: call it a job portal; never "straight from employers"; no fake testimonials; no total job count; no JobPosting markup.
- OPT/immigration answers (if any) must say: general information, not legal advice, confirm with your DSO; never claim a job guarantees sponsorship.
- One page only. No mass edits, no publishing, no merge. Claude reviews; Franklin approves.

## Deliver
Write your findings to docs/ops/denver-faq-factcheck-2026-12-19.md (docs-only commit) and tell Franklin it is ready. Later, only after Franklin approves Claude's draft, you will build the one-page PR.
