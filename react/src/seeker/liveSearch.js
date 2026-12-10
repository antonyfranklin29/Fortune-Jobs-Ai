import {requireHistoryReady,filterHistoryJobs} from '../shared/h1b.js';
import { quickMatches } from './catalogue.js';
// Live Search: asks partner job networks (Jooble, WhatJobs) for openings right now and merges them
// with our own catalogue. Partners are searched through our edge functions, which keep the keys
// server-side and rate-limit each visitor. Nothing is stored.
export const LIVE_PARTNERS = [
  { source: 'jobg8', name: '', catalogue: true },
  { source: 'jooble', name: 'Jooble', endpoint: 'jooble-search' },
  { source: 'whatjobs', name: 'WhatJobs', endpoint: 'whatjobs-search' },
];
export const PARTNER_SOURCES = new Set(LIVE_PARTNERS.map(p => p.source));
export const partnerName = source => LIVE_PARTNERS.find(p => p.source === source)?.name || '';

const DAY = 86400000;

// "2026-11-13T10:00:00", "3 days ago", "Today", "1 hour ago" → ISO date, or null when unknown.
export function partnerPostedAt(value, now = Date.now()) {
  const text = String(value || '').trim();
  if (!text) return null;
  const parsed = Date.parse(text);
  if (Number.isFinite(parsed)) return parsed > now + DAY ? null : new Date(parsed).toISOString();
  if (/^(today|just now)$/i.test(text) || /\b(hour|minute|second)s?\b/i.test(text)) return new Date(now).toISOString();
  if (/^yesterday$/i.test(text)) return new Date(now - DAY).toISOString();
  const m = text.match(/(\d+)\+?\s*(day|week|month)s?\b/i);
  if (!m) return null;
  const days = Number(m[1]) * ({ day: 1, week: 7, month: 30 })[m[2].toLowerCase()];
  return new Date(now - days * DAY).toISOString();
}

// WhatJobs sends raw numbers such as "65000.000000 - 90000.000000". Show "$65,000 – $90,000";
// text that is already formatted ("$30 - $40 an hour") is kept as sent.
const money = n => '$' + n.toLocaleString('en-US', { maximumFractionDigits: n < 1000 && n % 1 ? 2 : 0, minimumFractionDigits: n < 1000 && n % 1 ? 2 : 0 });
export function partnerSalary(value) {
  const text = String(value || '').trim();
  const m = text.match(/^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/);
  if (!m) return text;
  const nums = [Number(m[1]), Number(m[2] ?? m[1])].filter(n => n > 0);
  if (!nums.length) return '';
  const [low, high] = [Math.min(...nums), Math.max(...nums)];
  return low === high ? money(low) : `${money(low)} – ${money(high)}`;
}

export function partnerJob(row, source) {
  return {
    job_title: row.title, company: row.company || '', location: row.location || '',
    // Partners send "0.000000 - 0.000000" when there is no pay range: show no salary then.
    salary: /[1-9]/.test(String(row.salary || '')) ? partnerSalary(row.salary) : '',
    apply_url: row.url, job_description: row.description || '', source, posted_at: partnerPostedAt(row.date),
    live_partner: partnerName(source),
  };
}

async function askPartner({ endpoint, source }, query, signal, fetchImpl) {
  const config = typeof window === 'object' ? window.FJ_CONFIG : null;
  if (!config) throw new Error('Live source unavailable');
  const response = await fetchImpl(config.url + '/functions/v1/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: config.key },
    credentials: 'omit', signal, body: JSON.stringify(query),
  });
  if (!response.ok) throw new Error('Live source unavailable');
  const data = await response.json();
  if (!Array.isArray(data?.jobs)) throw new Error('Invalid live source response');
  return data.jobs.filter(r => r?.title && r?.url).map(r => partnerJob(r, source));
}

export const LIVE_SOURCE_TIMEOUT_MS = 12000;
const cancelled = () => new DOMException('Search cancelled', 'AbortError');

// Bound each source independently, including transports that ignore AbortSignal.
// Caller cancellation is never reported as a provider outage. No automatic retries.
async function sourceResult(load, signal) {
  if (signal?.aborted) throw cancelled();
  const controller = new AbortController();
  let timer, abort;
  const interrupted = new Promise((_, reject) => {
    abort = () => { controller.abort(); reject(cancelled()); };
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Live source timed out'));
    }, LIVE_SOURCE_TIMEOUT_MS);
  });
  try {
    const jobs = await Promise.race([Promise.resolve().then(() => {
      if (signal?.aborted) throw cancelled();
      return load(controller.signal);
    }), interrupted]);
    if (signal?.aborted) throw cancelled();
    return { jobs, available: true };
  } catch (error) {
    if (signal?.aborted) throw cancelled();
    if (error?.code === 'H1B_UNAVAILABLE') throw error;
    return { jobs: [], available: false };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

const sameJob = job => `${String(job.job_title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${String(job.company || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;

// Keep the catalogue copy for duplicates, then newest first.
export function mergeLive(catalogue, partners) {
  const seen = new Set(), out = [];
  for (const job of [...catalogue, ...partners]) {
    const key = sameJob(job);
    if (seen.has(key)) continue;
    seen.add(key); out.push(job);
  }
  return out.sort((a, b) => (Date.parse(b.posted_at) || 0) - (Date.parse(a.posted_at) || 0));
}

// Live Search shows only partners that pay us per click (WhatJobs today; Jobg8 from January),
// in the same card layout as Quick Match, capped at the plan's result limit. Our own catalogue
// (Adzuna, USAJobs, company boards) is Quick Match.
export const PAID_PARTNERS = LIVE_PARTNERS.filter(p => ['jobg8','whatjobs'].includes(p.source));

export async function liveSearch({ q, location = '', sponsorship = '' }, _catalogueSearch, signal, fetchImpl = (...a) => fetch(...a), limit = 10) {
  const query = { q: String(q || '').trim().slice(0, 120), location: String(location || '').trim().slice(0, 120), page: 1 };
  if (signal?.aborted) throw cancelled();
  if (!query.q) return { jobs: [], status: 'complete' };
  if (sponsorship === 'recent_h1b') await requireHistoryReady(signal, fetchImpl);
  const results = await Promise.all(PAID_PARTNERS.map(p => sourceResult(sourceSignal => p.catalogue
    ? quickMatches(query.q, { location: query.location, country: 'us', source: 'jobg8', sponsorship }, sourceSignal, limit, fetchImpl)
        .then(rows => rows.filter(job => job.source === 'jobg8' && job.closed_at == null))
    : askPartner(p, query, sourceSignal, fetchImpl), signal)));
  if (signal?.aborted) throw cancelled();
  const lists = results.map(result => result.jobs);
  const turns = [];
  for (let i = 0; i < Math.max(0, ...lists.map(list => list.length)); i++) for (const list of lists) if (list[i]) turns.push(list[i]);
  const jobs = blendPartners([], sponsorship === 'recent_h1b' ? await filterHistoryJobs(turns, signal, fetchImpl) : turns, { max: limit }).slice(0, limit);
  if (signal?.aborted) throw cancelled();
  const available = results.filter(result => result.available).length;
  return { jobs, status: available === results.length ? 'complete' : available ? 'partial' : 'unavailable' };
}

// Normal searches: a few WhatJobs results mixed into our own list as regular cards, credited
// "Jobs by WhatJobs" with their tracking links unchanged (WhatJobs pays per click). Jooble stays in
// Live Search only, because its API key allows a limited number of requests.
export const BLEND_PARTNER = LIVE_PARTNERS.find(p => p.source === 'whatjobs');
export const BLEND_MAX = 5;
export const BLEND_EVERY = 4;

// Puts partner jobs after every BLEND_EVERY catalogue jobs (then at the end), skipping duplicates
// of each other and of our own jobs.
export function blendPartners(catalogue, partners, { max = BLEND_MAX, every = BLEND_EVERY } = {}) {
  const seen = new Set(catalogue.map(sameJob));
  const extra = [];
  for (const job of partners) {
    const key = sameJob(job);
    if (seen.has(key)) continue;
    seen.add(key); extra.push(job);
    if (extra.length >= max) break;
  }
  const out = [];
  let next = 0;
  catalogue.forEach((job, i) => {
    out.push(job);
    if ((i + 1) % every === 0 && next < extra.length) out.push(extra[next++]);
  });
  return out.concat(extra.slice(next));
}

export async function partnerBlend({ q, location = '' }, signal, fetchImpl = (...a) => fetch(...a)) {
  const query = { q: String(q || '').trim().slice(0, 120), location: String(location || '').trim().slice(0, 120), page: 1 };
  if (!query.q || !BLEND_PARTNER) return [];
  try { return await askPartner(BLEND_PARTNER, query, signal, fetchImpl); }
  catch (error) { if (signal?.aborted) throw error; return []; }
}
