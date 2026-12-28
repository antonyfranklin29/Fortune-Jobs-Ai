import { advertiserName } from './geo.mjs';
import sectors from '../config/care-sectors.json' with { type: 'json' };
// Public catalogue reads use the same anonymous access and visibility rules as Quick Match.
import { fixApplyUrl } from '../react/src/shared/applyUrl.js';

export const SITE = 'https://fortunejobsai.com';
export const MIN_CITY_JOBS = 5;
export const MIN_STATE_JOBS = 40;
export const CARE_ROLES = new Set([...sectors.healthcare, ...sectors.transport]);
export const statePageMinimum = role => CARE_ROLES.has(role) ? 5 : MIN_STATE_JOBS;
export const DISPLAY_LIMIT = 20;
const PAGE_SIZE = 1000;
const summaryFields = 'id,job_title,company,location,state_code,canonical_role,country,posted_at,expires_at,closed_at,source,apply_url,salary,is_remote,sponsorship,job_description,work_mode';
const postingFields = summaryFields;

export function applicationUrl(value) {
  try {
    const url = new URL(fixApplyUrl(value));
    if (url.protocol === 'https:' && !url.username && !url.password) return fixApplyUrl(value);
  } catch { /* An unparseable link cannot be used to apply. */ }
  return '';
}

export function openListing(job, now = Date.now()) {
  const posted = Date.parse(job?.posted_at);
  const expiry = job?.expires_at == null ? Infinity : Date.parse(job.expires_at);
  return !['remotive', 'himalayas'].includes(job?.source) && /^\d+$/.test(String(job?.id)) && job.country === 'us' && job.closed_at == null &&
    (job.posted_at == null || posted <= now) && expiry > now &&
    Boolean(job.job_title?.trim() && advertiserName(job.company) && job.location?.trim() && applicationUrl(job.apply_url)) &&
    !/\b(?:please ignore|do not apply|test listing|test posting|fortune jobs ai test)\b/i.test(job.job_title);
}

function cityName(value) {
  const city = String(value).split(',')[0].trim().toLowerCase().replace(/[.]/g, '');
  return city === 'new york city' ? 'new york' : city;
}

export function areaListings(rows, { city, state, role }, now = Date.now()) {
  const isBostonMl = state === 'MA' && role === 'machine-learning-engineer' && cityName(city) === 'boston';
  const seen = new Set();
  const listings = rows.filter(job => {
    if (!openListing(job, now) || job.state_code !== state || job.canonical_role !== role ||
        (city && cityName(job.location) !== cityName(city))) return false;
    // Roche requisition 202612-131353 and both associated Adzuna details returned 410.
    if (isBostonMl && job.source === 'adzuna' && job.company === 'Roche' &&
        job.job_title === 'Machine Learning Engineer III' && ['57750', '57752'].includes(String(job.id))) return false;
    const key = applicationUrl(job.apply_url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (isBostonMl) {
    // Two verified Adzuna copies of Roche requisition 202612-131352.
    // Keep the copy with listed pay, but leave the other copy visible if it is the only open one.
    const isRocheEngineerII = job => job.source === 'adzuna' && job.company === 'Roche' &&
      job.job_title === 'Machine Learning Engineer II';
    if (listings.some(job => String(job.id) === '57753' && isRocheEngineerII(job))) {
      return listings.filter(job => String(job.id) !== '57751' || !isRocheEngineerII(job));
    }
  }
  return listings;
}

export function cityListings(rows, target, now = Date.now()) {
  return areaListings(rows, target, now).slice(0, DISPLAY_LIMIT);
}

export function eligiblePosting(job, now = Date.now()) {
  if (!openListing(job, now) || job.source !== 'employer_direct' || !job.posted_at || !job.expires_at ||
      job.is_remote || /^remote$/i.test(job.work_mode || '') ||
      !/^[A-Z]{2}$/.test(job.state_code || '') || !job.location.includes(',') ||
      (job.job_description || '').trim().length < 50) return false;
  const destination = new URL(applicationUrl(job.apply_url));
  // The Fortune Jobs AI site itself is not an employer application destination.
  return !/(^|\.)fortunejobsai\.com$/i.test(destination.hostname);
}

export const postingPath = id => '/jobs/posting/' + id + '/';

export function jobPosting(job, now = Date.now()) {
  if (!eligiblePosting(job, now)) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.job_title.trim(),
    description: job.job_description.trim(),
    identifier: { '@type': 'PropertyValue', name: job.company.trim(), value: String(job.id) },
    datePosted: new Date(job.posted_at).toISOString(),
    validThrough: new Date(job.expires_at).toISOString(),
    hiringOrganization: { '@type': 'Organization', name: job.company.trim() },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressLocality: job.location.split(',')[0].trim(),
        addressRegion: job.state_code,
        addressCountry: 'US',
      },
    },
    url: SITE + postingPath(job.id),
  };
}

// Adzuna lists U.S. places as "City, Some County"; show "City, ST" (Franklin, Nov 19 2026).
export function cityStateRow(job) {
  const text = String(job.location || '');
  if (!/^[A-Z]{2}$/.test(job.state_code || '') || !/,\s*[^,]*\bcounty\s*$/i.test(text)) return job;
  return { ...job, location: text.split(',')[0].trim() + ', ' + job.state_code };
}

async function read(config, params) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(config.url + '/rest/v1/pre_scraped_jobs?' + new URLSearchParams(params), {
        headers: { apikey: config.key, Authorization: 'Bearer ' + config.key },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Error('Public catalogue returned HTTP ' + response.status), { status: response.status });
      }
      const rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('Expected a catalogue row array');
      return rows.map(cityStateRow);
    } catch (error) {
      const transient = [500, 503, 504].includes(error.status) || ['TimeoutError', 'AbortError'].includes(error.name);
      if (attempt === 1 || !transient) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}

async function readPages(config, filters, select = summaryFields) {
  const rows = [];
  let after;
  for (let page = 0; page < 100; page++) {
    const batch = await read(config, {
      select, country: 'eq.us', closed_at: 'is.null', ...filters,
      order: 'id.asc', limit: String(PAGE_SIZE), ...(after && { id: 'gt.' + after }),
    });
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
    const last = batch.at(-1).id;
    if (!/^\d+$/.test(String(last)) || (after && Number(last) <= Number(after))) throw new Error('Catalogue pagination stalled');
    after = last;
  }
  throw new Error('Catalogue page limit reached');
}

export const readOpenCatalogue = config => readPages(config, { source: 'not.in.(remotive,himalayas)' });

export function newestFirst(a, b) {
  return (Date.parse(b.posted_at) || 0) - (Date.parse(a.posted_at) || 0) || Number(b.id) - Number(a.id);
}

export function sanJoseMlListingGroups(rows) {
  const exact = [];
  const related = [];
  for (const job of rows) {
    const group = /\bmachine[ -]+learning[ -]+engineer\b/i.test(job.job_title) ? exact : related;
    group.push(job);
  }
  return [
    { label: 'Machine Learning Engineer openings', rows: exact },
    { label: 'Related AI engineering openings', rows: related },
  ].filter(group => group.rows.length);
}

export async function getAreaListings(config, target, now = Date.now()) {
  const rows = await readPages(config, { source: 'not.in.(remotive,himalayas)', canonical_role: 'eq.' + target.role, state_code: 'eq.' + target.state });
  return areaListings(rows.sort(newestFirst), target, now);
}

export async function getEmployerPostings(config, id) {
  if (id === undefined) return readPages(config, { source: 'eq.employer_direct' }, postingFields);
  if (!/^\d+$/.test(String(id))) return [];
  return read(config, {
    select: postingFields, country: 'eq.us', source: 'eq.employer_direct', closed_at: 'is.null',
    id: 'eq.' + id, limit: '1',
  });
}
