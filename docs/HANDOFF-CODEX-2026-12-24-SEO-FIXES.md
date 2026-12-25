# Handoff to Codex — SEO audit fixes 1–5 (Dec 24, 2026)

Franklin approved all five fixes from the Dec 20 technical SEO audit on Dec 24. Build them as **small, separate PRs, one per fix, in this order**. Do not merge; Franklin approves each merge, and Claude reviews.

Audit evidence (Dec 20): generated job, salary, city and entry-level pages are complete in raw HTML. The gaps are on React pages and the homepage.

## Fix 1: plain links on the homepage (biggest crawl gain)
- Raw HTML of `/` (before JavaScript) has only 5 links.
- Add a short static block to the homepage's prerendered content (source in `react/`, published `index.html`; keep source, build and published HTML in sync like #109). Link plainly to `/jobs/`, `/salaries/`, `/jobs/entry-level/`, `/jobs/remote/`, and about 8 top role hubs that exist in the sitemap (software engineer, data analyst, registered nurse, business analyst…). Link only to URLs in `sitemap.xml`.
- No job counts, no "straight from employers".
- **Verify:** raw HTML link count; then in Search Console, URL Inspection → View crawled page shows the links. "Discovered – currently not indexed" (231 on Dec 20) should fall over 2–4 weeks.

## Fix 2: make AI Studio crawlable
- `/ai-studio.html` raw HTML has 0 words, no H1, and 0 inbound plain links. It's also missing from the sitemap.
- Add a static H1, a 2–3 sentence intro and the three section headings to the prerendered HTML (like other React pages).
- Add it to `sitemap.xml`, add a footer link, and add a link from `/resume-search.html`.
- **Verify:** raw HTML has an H1 and words. After Google's next sitemap read, URL Inspection shows "URL is on Google" or "Discovered".

## Fix 3: static intros for Find Jobs and the resume builder
- `/find-jobs.html` (71 words) and `/resume-builder.html` (63 words) are thin before JavaScript.
- Add a short honest static intro and plain links to related pages (`/jobs/`, `/resume-search.html`, `/ai-studio.html`).
- **Verify:** raw HTML word count, and URL Inspection's rendered vs crawled HTML.

## Fix 4: homepage LCP from 3.2 s to under 2.5 s (mobile lab test)
- PageSpeed (Dec 20): home scored 93 with LCP 3.2 s; category and salary pages hit 0.9 s.
- Inline the critical CSS for the homepage intro, preload the font, and defer non-critical scripts. Don't change content.
- **Verify:** PageSpeed Insights mobile LCP under 2.5 s; later, the Search Console Core Web Vitals report once there's field data.

## Fix 5: logo width and height on generated pages
- On all ~2,100 generated pages, the header logo `<img src="/favicon.svg">` has no width or height attributes.
- Add them in the page generator template (`scripts/build-job-seo.mjs` / `jobs/geo.mjs`).
- **Verify:** PageSpeed "Image elements have explicit width and height" passes; no change in CLS.

## Rules
- Call it a "job portal". No total job counts. Never "straight from employers". No JobPosting markup.
- No forced index requests and no lastmod bumps beyond real content changes.
- One fix per PR, with tests (`npm run test:seo-priority`, the React build, and root tests with only the existing failures).
- Log each merge date in `docs/ops/seo-faq-experiments.md` (or a new `docs/ops/seo-fixes-2026-12.md`). A fix isn't done until Search Console confirms it.
