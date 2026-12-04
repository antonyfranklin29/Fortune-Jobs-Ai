import {salaryStats} from './demand.mjs';
import {entryEvidence} from './levels.mjs';
import {dateLabel, fmt, payRange} from './geo.mjs';

// Deliberately limited to the four pages in the December 4 brief.
export const TOP_JOB_PAGES = new Set([
  '/jobs/entry-level/business-analyst/virginia/',
  '/jobs/entry-level/software-engineer/virginia/',
  '/jobs/business-analyst/alabama/',
  '/jobs/accountant/',
]);

export function topAnswer({title, role, place, rows, date, entry = false}) {
  const jobs = entry ? rows.filter(job => entryEvidence(job).entry && !entryEvidence(job).internship) : rows;
  const pay = salaryStats(jobs, role);
  const noun = `${entry ? 'entry-level and new-grad ' : ''}${title} jobs`;
  const payText = pay
    ? `Listed pay: ${payRange(pay)} (25th–75th percentile of ${fmt(pay.count)} listed salary midpoints).`
    : 'There is not enough listed pay to show a range.';
  const answer = `Fortune Jobs AI lists ${fmt(jobs.length)} open ${noun} in ${place}, updated ${dateLabel(date)}. ${payText} This job portal brings together catalogue listings so you can compare opportunities. Check each original posting for current availability, experience requirements and application instructions.`;
  const entryCount = jobs.filter(job => entryEvidence(job).entry && !entryEvidence(job).internship).length;
  const faq = [
    {q: `How many ${noun} are listed in ${place}?`, a: `This catalogue snapshot lists ${fmt(jobs.length)} open ${noun} in ${place} as of ${dateLabel(date)}. Counts describe this job portal, not every vacancy in the market.`},
    {q: `What pay is listed for these ${title} jobs?`, a: pay
      ? `${payText} Only explicit listed pay in the same unit is used; hourly and annual amounts are not mixed, and listings without usable pay are excluded.`
      : 'There is not enough listed pay to show a range. A range requires at least eight open listings with usable pay in the same unit; check individual postings for compensation.'},
    {q: entry ? 'How are entry-level jobs identified?' : 'Are entry-level jobs available?', a: `${entry ? 'These listings match' : fmt(entryCount)+(entryCount===1?' listing matches':' listings match')} explicit early-career titles or descriptions mentioning 0–2 years or no experience required. Senior titles and internships are excluded from this entry-level count; check each posting for degree and experience requirements.`},
    {q: 'Can I find jobs that mention visa sponsorship or OPT?', a: 'Use the work-authorization filter in job search to look for sponsorship or OPT mentions. A mention does not guarantee sponsorship or eligibility; confirm the requirements with the employer.'},
    {q: 'How do I apply?', a: 'Open a listing and follow its application link, then check the destination posting for current instructions. Listings come from career boards and job-search partners; Fortune Jobs AI is a job portal and does not guarantee an interview or offer.'},
  ];
  return {answer, faq, count: jobs.length, pay, entryCount};
}
