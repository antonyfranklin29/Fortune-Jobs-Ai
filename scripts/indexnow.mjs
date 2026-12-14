// Tell Bing (and other IndexNow engines) which public pages changed, so they recrawl them now.
// Usage: node scripts/indexnow.mjs <changed file paths...>   (e.g. from git diff --name-only)
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const SITE = 'https://fortunejobsai.com';
export const KEY = '1f0e8b72f79c843779156477ed99e958';

// Bing flags large daily batches ("IndexNow batch mode"). Most nightly diffs only move a job count
// or an "updated" date, so compare pages with numbers and month names removed: a page counts as
// changed only when its wording or listings changed (a new or removed job, employer or link).
const MONTHS = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
export function signature(html) {
  return html.replace(/\d+/g, '#').replace(MONTHS, 'M').replace(/\s+/g, ' ');
}

export function previousVersion(file) {
  try { return execFileSync('git', ['show', 'HEAD~1:' + file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); }
  catch { return null; }
}

// jobs/data-analyst/raleigh-nc/index.html -> https://fortunejobsai.com/jobs/data-analyst/raleigh-nc/
// Only indexable HTML pages count: pages marked noindex are skipped, and removed files are ignored.
// New pages always count; existing pages only when signature() changed.
export function urlsFor(files, read = file => existsSync(file) ? readFileSync(file, 'utf8') : null, previous = () => null) {
  const urls = new Set();
  for (const file of files) {
    if (!/^((?:jobs|salaries|h1b)\/.*index\.html|index\.html|[a-z-]+\.html)$/.test(file) || file === 'results.html') continue;
    const html = read(file);
    if (!html || /<meta name="robots" content="noindex/.test(html)) continue;
    const before = previous(file);
    if (before && signature(before) === signature(html)) continue;
    urls.add(SITE + '/' + file.replace(/index\.html$/, ''));
  }
  return [...urls].slice(0, 10000);
}

// Send small groups with a pause between them instead of one large batch.
export const GROUP = 50;
export async function pingInGroups(urls, { fetchImpl = fetch, pauseMs = 15000, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (!urls.length) return 'nothing to submit';
  const results = [];
  for (let i = 0; i < urls.length; i += GROUP) {
    if (i) await sleep(pauseMs);
    results.push(await ping(urls.slice(i, i + GROUP), fetchImpl));
  }
  return urls.length + ' URLs submitted in ' + results.length + ' group(s)';
}

export async function ping(urls, fetchImpl = fetch) {
  if (!urls.length) return 'nothing to submit';
  const response = await fetchImpl('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: 'fortunejobsai.com', key: KEY, keyLocation: SITE + '/' + KEY + '.txt', urlList: urls }),
  });
  if (![200, 202].includes(response.status)) throw new Error('IndexNow returned HTTP ' + response.status);
  return urls.length + ' URLs submitted (HTTP ' + response.status + ')';
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const files = process.argv.slice(2);
  const urls = urlsFor(files, undefined, previousVersion);
  console.log(files.length + ' changed files; ' + urls.length + ' pages with new or removed listings or wording.');
  console.log(await pingInGroups(urls));
}
