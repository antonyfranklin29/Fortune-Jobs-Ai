import { describe, expect, it, vi } from 'vitest';
import { LIVE_SOURCE_TIMEOUT_MS, liveSearch, mergeLive, partnerJob, partnerPostedAt, blendPartners, partnerBlend } from './liveSearch.js';

const NOW = Date.parse('2026-11-13T12:00:00Z');

describe('partnerPostedAt', () => {
  it('reads ISO dates, relative ages and unknowns', () => {
    expect(partnerPostedAt('2026-11-12T08:00:00Z', NOW)).toBe('2026-11-12T08:00:00.000Z');
    expect(partnerPostedAt('3 days ago', NOW)).toBe(new Date(NOW - 3 * 86400000).toISOString());
    expect(partnerPostedAt('2 hours ago', NOW)).toBe(new Date(NOW).toISOString());
    expect(partnerPostedAt('', NOW)).toBeNull();
    expect(partnerPostedAt('soon', NOW)).toBeNull();
  });
});

describe('mergeLive', () => {
  it('keeps our catalogue copy of a duplicate and sorts newest first', () => {
    const ours = { job_title: 'Data Analyst', company: 'Acme Inc', apply_url: 'https://acme.com/1', posted_at: '2026-11-10T00:00:00Z', source: 'greenhouse' };
    const dup = partnerJob({ title: 'Data analyst', company: 'ACME, Inc.', url: 'https://jooble.org/x', date: '2026-11-12T00:00:00Z' }, 'jooble');
    const fresh = partnerJob({ title: 'BI Analyst', company: 'Beta', url: 'https://whatjobs.com/y', date: '2026-11-13T00:00:00Z' }, 'whatjobs');
    const merged = mergeLive([ours], [dup, fresh]);
    expect(merged.map(j => j.apply_url)).toEqual(['https://whatjobs.com/y', 'https://acme.com/1']);
    expect(fresh.live_partner).toBe('WhatJobs');
  });
});

describe('liveSearch', () => {
  it('asks WhatJobs and our stored Jobg8 rows, never Jooble or the broad catalogue callback', async () => {
    window.FJ_CONFIG = { url: 'https://example.supabase.co', key: 'anon' };
    const fetchImpl = vi.fn(async () => Response.json({ jobs: [{ title: 'Nurse', company: 'Care', url: 'https://whatjobs.test/n', date: 'Today' }] }));
    const catalogue = vi.fn(async () => [{ job_title: 'Ours', company: 'Acme' }]);
    const { jobs, status } = await liveSearch({ q: 'nurse', location: 'Greenville, NC' }, catalogue, undefined, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const call = fetchImpl.mock.calls.find(([url]) => url.endsWith('whatjobs-search'));
    expect(call).toBeTruthy();
    expect(new URL(fetchImpl.mock.calls[0][0]).searchParams.get('source')).toBe('eq.jobg8');
    expect(JSON.parse(call[1].body)).toEqual({ q: 'nurse', location: 'Greenville, NC', page: 1 });
    expect(catalogue).not.toHaveBeenCalled();
    expect(status).toBe('partial');
    expect(jobs.map(j => j.live_partner)).toEqual(['WhatJobs']);
  });

  it('shows at most the plan limit and survives a partner failure', async () => {
    window.FJ_CONFIG = { url: 'https://example.supabase.co', key: 'anon' };
    const many = { jobs: Array.from({ length: 20 }, (_, i) => ({ title: `RN ${i}`, company: `Co ${i}`, url: `https://w.test/${i}` })) };
    expect((await liveSearch({ q: 'nurse' }, null, undefined, async () => Response.json(many))).jobs).toHaveLength(10);
    expect((await liveSearch({ q: 'nurse' }, null, undefined, async () => Response.json(many), 15)).jobs).toHaveLength(15);
    expect(await liveSearch({ q: 'nurse' }, null, undefined, async () => new Response('down', { status: 503 }))).toEqual({ jobs: [], status: 'unavailable' });
  });

  it('distinguishes valid empty responses from failures, without extra partner calls', async () => {
    window.FJ_CONFIG = { url: 'https://db.test', key: 'fixture' };
    const fetchImpl = vi.fn(async url => Response.json(url.includes('/rest/') ? [] : { jobs: [] }));
    expect(await liveSearch({ q: 'Analyst' }, null, undefined, fetchImpl)).toEqual({ jobs: [], status: 'complete' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const failed of [async () => { throw Error('offline'); }, async () => Response.json({ error: 'bad response' })]) {
      const partial = url => url.includes('/rest/') ? Response.json([]) : failed();
      expect(await liveSearch({ q: 'Analyst' }, null, undefined, partial)).toEqual({ jobs: [], status: 'partial' });
    }
  });

  it('keeps healthy catalogue jobs when the live endpoint is unavailable', async () => {
    const row = { source: 'jobg8', job_title: 'Software Engineer', company: 'Example', location: 'Texas', country: 'us', closed_at: null, posted_at: new Date().toISOString(), apply_url: 'https://example.test/job' };
    const fetchImpl = async url => url.includes('/rest/') ? Response.json([row]) : new Response('', { status: 503 });
    const result = await liveSearch({ q: 'Software Engineer' }, null, undefined, fetchImpl);
    expect(result.status).toBe('partial');
    expect(result.jobs[0].apply_url).toBe(row.apply_url);
  });

  it('bounds a hung source and keeps the healthy source, without automatic retries', async () => {
    vi.useFakeTimers();
    try {
      let partnerSignal;
      const fetchImpl = vi.fn((url, init) => {
        if (url.includes('/rest/')) return Promise.resolve(Response.json([]));
        partnerSignal = init.signal;
        return new Promise(() => {});
      });
      const pending = liveSearch({ q: 'Analyst' }, null, undefined, fetchImpl);
      await vi.advanceTimersByTimeAsync(LIVE_SOURCE_TIMEOUT_MS);
      expect(await pending).toEqual({ jobs: [], status: 'partial' });
      expect(partnerSignal.aborted).toBe(true);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('propagates caller abort even if transports ignore it', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(() => new Promise(() => {}));
    const pending = liveSearch({ q: 'Analyst' }, null, controller.signal, fetchImpl);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await assertion;
    const already = new AbortController(); already.abort();
    await expect(liveSearch({ q: 'Analyst' }, null, already.signal, fetchImpl)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not label missing configuration as genuine zero matches', async () => {
    const previous = window.FJ_CONFIG;
    delete window.FJ_CONFIG;
    try {
      expect(await liveSearch({ q: 'Analyst' }, null, undefined, vi.fn())).toEqual({ jobs: [], status: 'unavailable' });
    } finally { window.FJ_CONFIG = previous; }
  });

  it('does nothing without a search term', async () => {
    const fetchImpl = vi.fn();
    expect(await liveSearch({ q: '  ' }, async () => [], undefined, fetchImpl)).toEqual({ jobs: [], status: 'complete' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('blending WhatJobs into normal results', () => {
  const ours = n => Array.from({ length: n }, (_, i) => ({ job_title: `Our job ${i}`, company: 'Acme' }));
  const wj = (title, company = 'Grifols') => ({ job_title: title, company, live_partner: 'WhatJobs', source: 'whatjobs' });

  it('puts one partner job after every 4 of ours, at most 5, no duplicates', () => {
    const partners = [wj('Nurse'), wj('Nurse'), wj('Our job 1', 'Acme'), wj('RN'), wj('LPN'), wj('CNA'), wj('Aide'), wj('Tech')];
    const out = blendPartners(ours(12), partners);
    expect(out.filter(j => j.live_partner).map(j => j.job_title)).toEqual(['Nurse', 'RN', 'LPN', 'CNA', 'Aide']);
    expect(out[4].job_title).toBe('Nurse');
    expect(out[9].job_title).toBe('RN');
    expect(out).toHaveLength(17);
  });

  it('adds partner jobs at the end when we have few results, and keeps ours when there are none', () => {
    expect(blendPartners(ours(2), [wj('Nurse')]).map(j => j.job_title)).toEqual(['Our job 0', 'Our job 1', 'Nurse']);
    expect(blendPartners(ours(3), [])).toHaveLength(3);
  });

  it('hides an all-zero partner salary', () => {
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '0.000000 - 0.000000' }, 'whatjobs').salary).toBe('');
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '$30 - $40' }, 'whatjobs').salary).toBe('$30 - $40');
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '65000.000000 - 90000.000000' }, 'whatjobs').salary).toBe('$65,000 – $90,000');
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '25.500000 - 30.000000' }, 'whatjobs').salary).toBe('$25.50 – $30');
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '72000.000000 - 72000.000000' }, 'whatjobs').salary).toBe('$72,000');
    expect(partnerJob({ title: 'RN', url: 'https://x.test', salary: '0.000000 - 55000.000000' }, 'whatjobs').salary).toBe('$55,000');
  });

  it('asks only WhatJobs, and only with a keyword', async () => {
    window.FJ_CONFIG = { url: 'https://db.test', key: 'k' };
    const calls = [];
    const fetchImpl = async (url, opts) => { calls.push(String(url)); return { ok: true, json: async () => ({ jobs: [{ title: 'RN', url: 'https://w.test/1', company: 'P' }] }) }; };
    expect(await partnerBlend({ q: '' }, undefined, fetchImpl)).toEqual([]);
    const rows = await partnerBlend({ q: 'Nurse', location: 'Georgia' }, undefined, fetchImpl);
    expect(calls).toEqual(['https://db.test/functions/v1/whatjobs-search']);
    expect(rows[0].live_partner).toBe('WhatJobs');
  });
});

describe('live jobs link', () => {
  it('keeps the search and location', async () => {
    const { liveJobsUrl } = await import('./ResultsPage.jsx');
    expect(liveJobsUrl({ q: ' Registered Nurse ', location: 'Georgia' })).toBe('./results.html?mode=live&q=Registered+Nurse&location=Georgia');
    expect(liveJobsUrl({ q: 'Data Analyst' })).toBe('./results.html?mode=live&q=Data+Analyst');
  });
});
