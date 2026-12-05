import test from 'node:test';
import {ROLES} from '../supabase/functions/job-ingest/config.mjs';
import assert from 'node:assert/strict';
import {assessCatalogue, readCatalogue, US_STATE_CODES} from '../scripts/catalogue-health.mjs';

test('read-only catalogue fetch uses public fields and pages without sending data', async () => {
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({url: String(url), options});
    return {ok: true, json: async () => requests.length === 1
      ? Array.from({length: 1000}, (_, i) => ({id: i + 1, source: 'adzuna'}))
      : [{id: 1001, source: 'indeed'}]};
  };
  const rows = await readCatalogue({fetchImpl, key: 'public-test-key'});
  assert.equal(rows.length, 1001);
  assert.equal(requests.length, 2);
  assert.doesNotMatch(requests[0].url, /[?&]id=/);
  assert.match(requests[1].url, /[?&]id=gt\.1000(&|$)/);
  for (const request of requests) {
    assert.equal(request.options.method, undefined); // GET only
    assert.match(request.url, /select=id%2Csource%2Cstate_code%2Cposted_at%2Clast_seen_at/);
    assert.doesNotMatch(request.url, /resume|profile|email/);
    assert.equal(new URL(request.url).searchParams.get('country'), 'eq.us');
  }
});

test('coverage reports distinct recently seen jobs, not the gross open count', () => {
  const now = new Date('2026-12-05T00:00:00Z');
  const row = { source: 'adzuna', state_code: 'TX', canonical_role: 'data-analyst',
    job_title: 'Data Analyst', company: 'Example', location: 'Austin, TX',
    posted_at: '2026-12-01T00:00:00Z', last_seen_at: '2026-12-04T00:00:00Z' };
  const rows = Array.from({length: 50}, (_, i) => ({...row, company: `Example ${i}`}));
  const covered = assessCatalogue([...rows, ...rows], {now}).role_state_coverage;
  assert.equal(covered.filled, 1);
  assert.equal(covered.cells, ROLES.roles.length * 51);
  assert.equal(assessCatalogue(rows.slice(1), {now}).role_state_coverage.filled, 0);
  const stale = rows.map(job => ({...job, last_seen_at: '2026-11-15T00:00:00Z'}));
  assert.equal(assessCatalogue(stale, {now}).role_state_coverage.filled, 0);
  assert.equal(assessCatalogue(stale.map(job => ({...job, ingest_feed: 'adzuna-us-it'})), {now}).role_state_coverage.filled, 1);
});

test('catalogues over 20,000 jobs are read in full', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    const start = (calls - 1) * 1000;
    const size = calls <= 25 ? 1000 : 500;
    return {ok: true, json: async () => Array.from({length: size}, (_, i) => ({id: start + i + 1, source: 'adzuna'}))};
  };
  const rows = await readCatalogue({fetchImpl, key: 'k'});
  assert.equal(rows.length, 25500);
});

test('stalled refresh is reported even when old jobs remain open', () => {
  const now = new Date('2026-10-24T20:00:00Z');
  const rows = Array.from({length: 320}, (_, i) => ({source: 'adzuna', state_code: US_STATE_CODES[i % 32],
    posted_at: '2026-10-20T00:00:00Z', last_seen_at: '2026-10-18T00:00:00Z'}));
  const report = assessCatalogue(rows, {now});
  assert.equal(report.posted_within_30_days, 320);
  assert.equal(report.states_with_recent_jobs, 32);
  assert.deepEqual(report.failures, ['missing_recent_states', 'catalogue_not_refreshed']);
});

test('healthy snapshot has no false alarm and excludes stale or future postings', () => {
  const now = new Date('2026-10-24T20:00:00Z');
  const rows = Array.from({length: 320}, (_, i) => ({source: 'adzuna', state_code: US_STATE_CODES[i % 50],
    posted_at: '2026-10-20T00:00:00Z', last_seen_at: '2026-10-24T12:00:00Z'}));
  rows.push({source: 'dice', state_code: 'XX', posted_at: '2026-09-01T00:00:00Z', last_seen_at: null});
  rows.push({source: 'dice', state_code: 'YY', posted_at: '2026-10-26T00:00:00Z', last_seen_at: null});
  const report = assessCatalogue(rows, {now});
  assert.equal(report.status, 'healthy');
  assert.equal(report.posted_within_30_days, 320);
  assert.equal(report.states_with_recent_jobs, 50);
  assert.equal(report.by_source.dice, 2);
});
