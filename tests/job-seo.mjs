import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARE_ROLES, applicationUrl, cityListings, jobPosting, readOpenCatalogue } from '../jobs/catalogue.mjs';
import { addSitemapUrls, planPages, renderArea, renderCity } from '../scripts/build-job-seo.mjs';
import { readFileSync } from 'node:fs';

const now = Date.parse('2026-11-11T16:00:00Z');
const target = { city: 'Raleigh', state: 'NC', role: 'data-analyst', title: 'Data Analyst' };
const job = {
  id: 100, country: 'us', canonical_role: 'data-analyst', state_code: 'NC',
  company: 'Sample Employer', job_title: 'Data Analyst', location: 'Raleigh, NC',
  posted_at: '2026-11-10T16:00:00Z', expires_at: '2026-12-01T16:00:00Z',
  closed_at: null, source: 'employer_direct', is_remote: false,
  apply_url: 'https://example.com/jobs/100?a=1&b=2',
  job_description: 'Maintain reporting dashboards and analyze data with the operations team.',
};

test('the catalogue reads past the public page limit without skipping IDs', async t => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(new URL(url));
    return Response.json(urls.length === 1
      ? Array.from({ length: 1000 }, (_, i) => ({ id: i + 1 }))
      : [{ id: 1001 }]);
  });
  const rows = await readOpenCatalogue({ url: 'https://catalogue.example.com', key: 'fixture' });
  assert.equal(rows.length, 1001);
  assert.equal(urls[0].searchParams.get('closed_at'), 'is.null');
  assert.equal(urls[0].searchParams.get('order'), 'id.asc');
  assert.equal(urls[1].searchParams.get('id'), 'gt.1000');
});

test('city results require a current distinct listing in the requested city, state and role', () => {
  const rows = [
    job, { ...job, id: 101 }, { ...job, id: 102, location: 'Raleigh Hills, OR', state_code: 'OR' },
    { ...job, id: 103, closed_at: '2026-11-11T10:00:00Z' },
    { ...job, id: 104, expires_at: '2026-11-11T10:00:00Z' },
    { ...job, id: 105, job_title: 'TEST Data Analyst, please ignore' },
    { ...job, id: 106, location: 'Raleigh Hills, NC' },
  ];
  assert.deepEqual(cityListings(rows, target, now).map(row => row.id), [100]);
  assert.equal(applicationUrl('javascript:alert(1)'), '');
  assert.equal(applicationUrl('https://user:pass@example.com/jobs'), '');
  assert.equal(applicationUrl(job.apply_url), job.apply_url);
  assert.equal(applicationUrl('https://www.adzuna.com/land/ad/1234'), 'https://www.adzuna.com/details/1234');
  assert.equal(applicationUrl('https://www.adzuna.com/land/ad/1234?se=one&v=two'), 'https://www.adzuna.com/land/ad/1234?se=one&v=two');
});

test('city HTML noindexes fewer than five listings and never emits JobPosting', () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({
    ...job, id: job.id + i, job_title: 'Data Analyst <example>', apply_url: job.apply_url + '&id=' + i,
  }));
  const detailIds = new Set(['100']);
  const sparse = renderCity(target, rows.slice(0, 4), detailIds, '2026-11-11');
  const indexable = renderCity(target, rows, detailIds, '2026-11-11');
  assert.match(sparse, /name="robots" content="noindex,follow"/);
  assert.doesNotMatch(indexable, /noindex|JobPosting|<example>/);
  assert.match(indexable, /Data Analyst &lt;example&gt;/);
  assert.match(indexable, /href="\/jobs\/posting\/100\/"/);
  for (const page of [sparse, indexable]) {
    assert.equal(page.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g)?.length, 1);
    assert.match(page, /data-cf-beacon=/);
  }
});

test('Google markup is built only from a complete, eligible, open employer listing', () => {
  const schema = jobPosting(job, now);
  assert.equal(schema['@type'], 'JobPosting');
  assert.equal(schema.description, job.job_description);
  assert.equal(schema.hiringOrganization.name, job.company);
  assert.equal(schema.jobLocation.address.addressLocality, 'Raleigh');
  assert.equal(schema.datePosted, '2026-11-10T16:00:00.000Z');
  assert.equal(schema.validThrough, '2026-12-01T16:00:00.000Z');
  assert.equal(schema.url, 'https://fortunejobsai.com/jobs/posting/100/');
  for (const changed of [
    { source: 'adzuna' }, { source: 'employer_feed' }, { expires_at: null },
    { expires_at: '2026-11-11T12:00:00Z' }, { closed_at: '2026-11-11T12:00:00Z' },
    { job_description: 'See link' }, { apply_url: 'https://fortunejobsai.com/contact.html' },
    { job_title: 'Test listing - do not apply' }, { work_mode: 'Remote' },
  ]) assert.equal(jobPosting({ ...job, ...changed }, now), null);
  assert.equal(jobPosting(undefined, now), null);
});

test('sitemap regeneration preserves existing pages and removes stale generated paths', () => {
  const initial = '<urlset><url><loc>https://fortunejobsai.com/</loc></url>\n</urlset>';
  const first = addSitemapUrls(initial, ['/jobs/', '/jobs/posting/100/']);
  const refreshed = addSitemapUrls(first, ['/jobs/']);
  assert.match(refreshed, /<loc>https:\/\/fortunejobsai\.com\/<\/loc>/);
  assert.match(refreshed, /<loc>https:\/\/fortunejobsai\.com\/jobs\/<\/loc>/);
  assert.doesNotMatch(refreshed, /posting\/100/);
  assert.equal(addSitemapUrls(refreshed, ['/jobs/']), refreshed);
});

test('state pages require 40 distinct open listings and cities use the full taxonomy', () => {
  const { roles } = JSON.parse(readFileSync(new URL('../config/job-roles.json', import.meta.url)));
  const { regions } = JSON.parse(readFileSync(new URL('../config/us-regions.json', import.meta.url)));
  const rows = Array.from({ length: 40 }, (_, i) => ({
    ...job, id: i + 100, apply_url: 'https://example.com/jobs/' + i,
  }));
  const nearly = planPages([...rows.slice(0, 39), { ...rows[0], id: 1000 }, { ...rows[39], closed_at: '2026-11-11' }], roles, regions, now);
  assert.equal(nearly.statePages.length, 0);
  const full = planPages(rows, roles, regions, now);
  assert.equal(full.statePages.length, 1);
  assert.equal(full.cityPages.length, 19 * roles.filter(role => !CARE_ROLES.has(role.id)).length);
  assert.equal(full.statePages[0].rows.length, 40);
  const html = renderArea(full.statePages[0].target, full.statePages[0].rows, new Set(), '2026-11-11',
    full.cityPages.filter(page => page.target.city === 'Raleigh' && page.rows.length));
  assert.match(html, /<title>40 Data Analyst Jobs in North Carolina \(Nov 2026\)/);
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.match(description, /^40 open Data Analyst jobs in North Carolina, updated November 11, 2026\. Hiring: Sample Employer\./);
  assert.ok(description.length <= 155, description);
  assert.match(html, /Showing 20 of 40 open listings/);
  assert.match(html, /href="\/jobs\/data-analyst\/raleigh-nc\/"/);
  assert.doesNotMatch(html, /noindex|JobPosting/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(schema['@type'], 'BreadcrumbList');
  assert.equal(schema.itemListElement.at(-1).item, 'https://fortunejobsai.com/jobs/data-analyst/north-carolina/');
});

test('annualPay reads yearly ranges and skips hourly pay', async () => {
  const { annualPay } = await import('../scripts/build-job-seo.mjs');
  assert.equal(annualPay('$62,000 - $141,000 per year'), 101500);
  assert.equal(annualPay('$102,400–$179,000'), 140700);
  assert.equal(annualPay('$90K'), 90000);
  assert.equal(annualPay('$45 per hour'), null);
  assert.equal(annualPay('$4,160'), null);
  assert.equal(annualPay(''), null);
});

test('area pages show a market snapshot built from their own listings', async () => {
  const { areaInsights, renderArea } = await import('../scripts/build-job-seo.mjs');
  const now = Date.parse('2026-11-15T12:00:00Z');
  const rows = [
    { id: 1, job_title: 'Data Analyst', company: 'Acme', location: 'Raleigh, NC', posted_at: '2026-11-14', salary: '$60,000–$80,000', is_remote: true, apply_url: 'https://acme.com/1' },
    { id: 2, job_title: 'Data Analyst II', company: 'Acme', location: 'Raleigh, NC', posted_at: '2026-11-01', salary: '$80,000–$100,000', apply_url: 'https://acme.com/2' },
    { id: 3, job_title: 'BI Analyst', company: 'Beta', location: 'Raleigh, NC', posted_at: '2026-11-13', salary: '$100,000–$120,000', apply_url: 'https://beta.com/3' },
  ];
  const facts = areaInsights(rows, now);
  assert.deepEqual(facts.pay, { low: 80000, median: 90000, high: 100000, count: 3 });
  assert.deepEqual(facts.companies, [['Acme', 2], ['Beta', 1]]);
  assert.equal(facts.recent, 2);
  assert.equal(facts.remote, 1);
  const html = renderArea({ role: 'data-analyst', title: 'Data Analyst', city: 'Raleigh', state: 'NC', stateName: 'North Carolina' }, rows, new Set(), '2026-11-15');
  assert.match(html, /Data Analyst job market in Raleigh, NC/);
  assert.doesNotMatch(html, /Middle half of listed salary midpoints/); // Fewer than five usable salaries.
  assert.match(html, /Top hiring companies/);
  assert.match(html, /resume-search\.html/);
});


test('catalogue retries transient failures once with the same page after two seconds', async t => {
  for (const failure of [500, 503, 504, 'TimeoutError', 'AbortError']) {
    const urls = [], waits = [];
    t.mock.method(globalThis, 'setTimeout', (callback, ms) => { waits.push(ms); queueMicrotask(callback); return 0; });
    t.mock.method(globalThis, 'fetch', async url => {
      urls.push(url);
      if (urls.length === 1) {
        if (typeof failure === 'string') throw new DOMException('timed out', failure);
        return new Response('{}', { status: failure });
      }
      return Response.json([{ id: 5 }]);
    });
    assert.deepEqual(await readOpenCatalogue({ url: 'https://fixture.test', key: 'public-fixture' }), [{ id: 5 }]);
    assert.equal(urls.length, 2); assert.equal(urls[0], urls[1]); assert.deepEqual(waits, [2000]);
    t.mock.restoreAll();
  }
});
test('catalogue stops after a second 500 and does not retry permanent errors', async t => {
  for (const status of [500, 401, 404]) {
    let calls = 0;
    t.mock.method(globalThis, 'setTimeout', callback => { queueMicrotask(callback); return 0; });
    t.mock.method(globalThis, 'fetch', async () => { calls++; return new Response('{}', { status }); });
    await assert.rejects(readOpenCatalogue({ url: 'https://fixture.test', key: 'public-fixture' }), new RegExp('HTTP ' + status));
    assert.equal(calls, status === 500 ? 2 : 1);
    t.mock.restoreAll();
  }
});
