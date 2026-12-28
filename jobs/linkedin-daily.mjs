// Daily 9 AM ET LinkedIn job post (Make scenario "LinkedIn daily job post 9 AM ET").
// Each nightly SEO refresh writes social/linkedin-daily.json: one post per real,
// recently posted job, taken from the top of an indexed role+state page. The
// link opens that job's detail view in the app. Make picks posts[day index mod length].
// Rules: job portal wording only, no job counts, no pay (not parsed here),
// never "straight from employers", never Jobg8 as the employer.
import { advertiserName } from './geo.mjs';

const BOLD = c => {
  const code = c.codePointAt(0);
  if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D5D4 + code - 65);
  if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D5EE + code - 97);
  if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7EC + code - 48);
  return c;
};
export const bold = text => [...String(text)].map(BOLD).join('');

const CARE = /nurse|nursing|therap|aide|medical|pharm|health|caregiver|assistant/i;
const DRIVE = /driver|truck|cdl/i;
const DATA = /data|analyst|scien/i;
const icon = role => CARE.test(role) ? '🩺' : DRIVE.test(role) ? '🚚' : DATA.test(role) ? '📊' : '💻';
const tag = text => '#' + String(text).replace(/[^A-Za-z0-9]+/g, '');
const day = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const MAX_AGE = 3 * 86400000;

export function linkedinPost(job, target, url) {
  const where = String(job.location || target.stateName).trim() + (job.is_remote || /remote/i.test(job.work_mode || '') ? ' (Remote)' : '');
  return [
    '🚀 ' + bold('NOW HIRING: ' + job.job_title.trim().toUpperCase()) + ' ' + icon(target.title),
    '',
    '🏢 Company: ' + job.company.trim(),
    '📍 Location: ' + where,
    '🗓️ Posted: ' + day(job.posted_at),
    '',
    'See the full job on Fortune Jobs AI, a free job portal. Use the AI coach to tailor your resume, write a cover letter and prep for the interview, then apply.',
    '',
    '👉 ' + url,
    '',
    ['#Hiring', tag(target.title + 'Jobs'), tag(target.stateName + 'Jobs'), '#JobSearch', '#FortuneJobsAI'].join(' '),
  ].join('\n');
}

// Opens the job's own detail view in the app (results.html?jobId=…&source=…),
// the same link the site's "Copy link" button makes (react/src/seeker/jobLinks.js).
export function jobUrl(job) {
  const url = new URL('https://fortunejobsai.com/results.html');
  url.searchParams.set('jobId', String(job.id));
  url.searchParams.set('source', String(job.source || 'catalogue'));
  url.searchParams.set('q', String(job.job_title).slice(0, 120));
  if (job.location) url.searchParams.set('location', String(job.location).slice(0, 120));
  url.searchParams.set('mode', 'quick');
  url.searchParams.set('country', 'us');
  return url.href;
}

export function pickLinkedInPosts(statePages, pathFor, now, limit = 28) {
  const byRole = new Map();
  for (const { target, rows } of statePages) {
    const job = rows[0];
    if (!job || job.source === 'jobg8' || !advertiserName(job.company)) continue;
    if (!job.job_title || job.job_title.length > 70 || !job.posted_at) continue;
    const age = now - Date.parse(job.posted_at);
    if (!(age >= 0 && age <= MAX_AGE)) continue;
    if (!byRole.has(target.role)) byRole.set(target.role, []);
    byRole.get(target.role).push({ job, target, size: rows.length });
  }
  for (const list of byRole.values()) list.sort((a, b) => b.size - a.size);
  const roles = [...byRole.keys()].sort((a, b) => byRole.get(b)[0].size - byRole.get(a)[0].size);
  const posts = [];
  for (let round = 0; posts.length < limit && roles.some(role => byRole.get(role)[round]); round++) {
    for (const role of roles) {
      const pick = byRole.get(role)[round];
      if (!pick || posts.length >= limit) continue;
      if (!/^[1-9]\d{0,19}$/.test(String(pick.job.id))) continue;
      const url = jobUrl(pick.job);
      posts.push({ job_id: String(pick.job.id), role: pick.target.title, state: pick.target.stateName, url, page: 'https://fortunejobsai.com' + pathFor(pick.target), text: linkedinPost(pick.job, pick.target, url) });
    }
  }
  return posts;
}
