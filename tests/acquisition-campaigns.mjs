import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCampaigns, campaignUrl, readCampaignSamples, TARGETS } from '../scripts/build-acquisition-campaigns.mjs';

const now = Date.parse('2026-12-08T18:00:00Z');
const row = (extra = {}) => ({ id: 1, job_title: 'Machine Learning Engineer', company: 'Example Company',
  location: 'New York, NY', state_code: 'NY', canonical_role: 'machine-learning-engineer', country: 'us',
  closed_at: null, expires_at: null, posted_at: '2026-12-07T12:00:00Z', source: 'greenhouse',
  apply_url: 'https://example.com/careers/1', ...extra });
const build = rows => buildCampaigns({ 'machine-learning-engineer': rows }, now);

test('a useful draft has a relevant tracked search, public evidence and publishing disabled', () => {
  const feed = build([row()]);
  assert.equal(feed.publish_enabled, false);
  assert.equal(feed.posts[0].approved, false);
  assert.equal(feed.posts[0].evidence.sample_only, true);
  assert.equal(feed.posts[0].evidence.examples[0].company, 'Example Company');
  assert.ok(feed.posts[0].post_caption.length <= 500);
  assert.doesNotMatch(feed.posts[0].post_caption, /\d+ open|salary|sponsors|straight from employers/i);
  const url = new URL(campaignUrl('Machine Learning Engineer', 'threads'));
  assert.equal(url.searchParams.get('q'), 'Machine Learning Engineer');
  assert.equal(url.searchParams.get('utm_campaign'), 'weekly_jobs');
  assert.equal(url.searchParams.get('utm_source'), 'threads');
  assert.equal(new URL(campaignUrl('Data Analyst', 'career_center')).searchParams.get('utm_medium'), 'email');
  assert.throws(() => campaignUrl('Data Analyst', 'unreviewed'));
});

test('exclude hidden, stale, invalid, off-role and test jobs even if an upstream read returns them', () => {
  for (const extra of [ {source:'jobg8'}, {company:'Jobg8'}, {closed_at:'2026-12-07'},
    {expires_at:'2026-12-07'}, {posted_at:null}, {posted_at:'2026-01-01'}, {posted_at:'2027-01-01'},
    {canonical_role:'software-engineer'}, {job_title:'Data Analyst'}, {state_code:null},
    {job_title:'Machine Learning Engineer TEST LISTING'}, {apply_url:'javascript:alert(1)'}, {country:'gb'} ]) {
    assert.equal(build([row(extra)]).posts.length, 0, JSON.stringify(extra));
  }
});

test('deduplicate sample application links and cap public evidence at three examples', () => {
  const feed = build([row(), row({id:2}), ...[3,4,5,6].map(id => row({id, apply_url:`https://example.com/careers/${id}`}))]);
  assert.equal(feed.posts[0].evidence.examples.length, 3);
  assert.equal(feed.posts[0].evidence.examples[1].id, '3');
  assert.equal(feed.skipped.length, 2);
});

test('three bounded anonymous GETs only; fail closed on errors and invalid payloads', async () => {
  const urls = [];
  const mock = async (value, options) => {
    const url = new URL(value); urls.push(url);
    assert.equal(url.pathname, '/rest/v1/pre_scraped_jobs');
    assert.equal(url.searchParams.get('limit'), '100');
    assert.equal(url.searchParams.get('closed_at'), 'is.null');
    assert.match(url.searchParams.get('source'), /jobg8/);
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, undefined); // fetch defaults to GET
    return Response.json([]);
  };
  const config = {url:'https://example.supabase.co', key:'public-anon-fixture'};
  const batches = await readCampaignSamples(config, now, mock);
  assert.equal(urls.length, 3);
  assert.deepEqual(Object.keys(batches), TARGETS.map(target => target.role));
  await assert.rejects(readCampaignSamples(config, now, async () => new Response('',{status:500})), /HTTP 500/);
  await assert.rejects(readCampaignSamples(config, now, async () => Response.json({error:'bad'})), /row array/);
});
