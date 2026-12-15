# Search Console analysis — Dec 15, 2026 (Claude, growth loop)

Window: Nov 15 – Dec 13 (GSC lags ~3 days). Free OpenSEO Search Console reads only.

## Findings
- Clicks are almost all branded: "fortune jobs ai" 11 clicks (position 1.2); home page 20 clicks.
- Non-branded queries had **0 clicks** in the window. Visible non-branded impressions rose from ~2–10/day (mid-Nov)
  to ~40–90/day (Dec) at an average position of ~30–45 (pages 3–5).
- The Dec click "drop" (Dec 7–13: 2 clicks vs Nov 30–Dec 6: 13) is fewer branded searches after launch week,
  not lost rankings. Total impressions rose 828 -> 1,005.
- Near page 1 (positions 8–10, 0 clicks): salary pages. Data scientist in CO (16 impr), OH (9), NC (7);
  data analyst in PA (13), FL (7), IL (6), TX (6); software engineer in WA (9).
- Top-3 position, 0 clicks: /jobs/business-analyst/new-york-ny/ (21 impr, pos 3.2) for "business analyst jobs nyc"-type queries.
  Its title leads with "13 Business Analyst Jobs", a small count next to large-board results.
- Noise: "site:boards.greenhouse.io ..." / "site:jobs.lever.co ..." queries (pos 1, 0 clicks): scraper-style searches; ignore.

## Baseline -> work -> outcome (3 pages)
| Page | Baseline (Nov 15–Dec 13) | Proposed work | Check on |
|---|---|---|---|
| /jobs/business-analyst/new-york-ny/ | 21 impr, pos 3.2, 0 clicks | Title/description test: lead with the value, not a small count (e.g. "Business Analyst Jobs in NYC: Entry-Level, Remote & Listed Pay"). Needs Franklin OK + Codex template change | Jan 5 (equal 3-week window) |
| /salaries/data-scientist/colorado/ | 16 impr, pos 9.3, 0 clicks | Add the listing count and the date to the title; show the sample size honestly; link to open DS jobs in CO | Jan 5 |
| /salaries/data-analyst/pennsylvania/ | 13 impr, pos 8.2, 0 clicks | Data last updated Nov 30. Refresh when new pay listings arrive; same title pattern as above | Jan 5 |

## Biggest lever (both Google and Bing)
Links from other sites. Bing knows 0 backlinks and has 85 pages indexed (Google: 919). College resource pages, LinkedIn,
Crunchbase/Product Hunt/AlternativeTo, and the GitHub repo website field (Franklin to set).
