// Home page FAQ, shown to visitors. It must match the crawler-readable block in react/index.html,
// which scripts/seo.cjs turns into FAQPage structured data (homeFaq.test.jsx checks they match).
import snapshot from './homeCatalogue.json' with {type: 'json'};
export const HOME_ANSWER = snapshot.answer;
export const HOME_FAQ = [
  {q: 'How many U.S. jobs are listed?', a: `Fortune Jobs AI lists ${snapshot.count.toLocaleString('en-US')} open jobs across roles in the United States as of ${snapshot.dateLabel}. Counts reflect the saved catalogue, not every vacancy in the market.`},
  { q: "What is Fortune Jobs AI?", a: "Fortune Jobs AI (fortunejobsai.com) is a free AI-powered job portal for college students, new graduates and job seekers. It lists open jobs refreshed daily, gives a free ATS resume score, and ranks jobs against your resume." },
  { q: 'Can I search without paying?', a: 'Searching jobs, the ATS resume score, AI job matching and the application tracker have free options. Pro offers more search results and AI actions; check the subscription panel for current plan details.' },
  { q: "Where do the jobs come from?", a: "Jobs come from employer career boards (Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Breezy), USAJOBS, and job-search partners such as Adzuna and WhatJobs. Every listing links to the original posting." },
  { q: "Can I find jobs that mention visa sponsorship or OPT?", a: "Yes. A work-authorization filter shows jobs whose listings mention visa sponsorship or OPT, which helps international students. Always confirm sponsorship with the employer." },
  { q: 'How should I interpret listed pay?', a: `${snapshot.payText} These figures describe current listed pay, not a salary survey or an expected offer. Listings without usable pay are excluded, and hourly and annual pay are not mixed.` },
];
