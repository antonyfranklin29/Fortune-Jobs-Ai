import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { openListing } from '../jobs/catalogue.mjs';
import { compileRoles, titleMatchesRole } from '../supabase/functions/job-ingest/lib.mjs';
import taxonomy from '../config/job-roles.json' with { type: 'json' };

const ROOT = new URL('../', import.meta.url);
const DAY = 86400000;
const roles = compileRoles(taxonomy);
export const TARGETS = [
  { role: 'machine-learning-engineer', hook: 'Looking for your next ML role?', tip: 'Compare the model, deployment and experience requirements before applying.' },
  { role: 'data-analyst', hook: 'Data Analyst search getting noisy?', tip: 'Compare the SQL, reporting and experience requirements before applying.' },
  { role: 'software-engineer', hook: 'Make your software job search focused.', tip: 'Compare the stack, location and experience requirements before applying.' },
];

export function campaignUrl(roleName, source) {
  if (!['threads', 'career_center'].includes(source)) throw new Error('Unsupported campaign source');
  return 'https://fortunejobsai.com/results.html?' + new URLSearchParams({
    mode: 'quick', country: 'us', q: roleName,
    utm_source: source, utm_medium: source === 'threads' ? 'social' : 'email',
    utm_campaign: source === 'threads' ? 'weekly_jobs' : 'career_centers',
  });
}

// Only a dated, bounded sample is read. Never present its size as a catalogue total.
export function buildCampaigns(batches, now = Date.now()) {
  const generated = new Date(now).toISOString();
  const date = generated.slice(0, 10);
  const posts = [];
  const skipped = [];
  for (const target of TARGETS) {
    const role = roles.find(item => item.id === target.role);
    const seen = new Set();
    const examples = (batches[target.role] || []).filter(job => {
      const posted = Date.parse(job.posted_at);
      // Extra embargo guard even if anonymous database visibility changes accidentally.
      if (job.source === 'jobg8' || !openListing(job, now) ||
          job.canonical_role !== role.id || !titleMatchesRole(job.job_title, role) ||
          !Number.isFinite(posted) || posted < now - 30 * DAY || posted > now ||
          !/^[A-Z]{2}$/.test(job.state_code || '')) return false;
      const key = job.apply_url;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 3).map(job => ({
      id: String(job.id), title: job.job_title, company: job.company,
      location: job.location, state: job.state_code, source: job.source,
      posted_at: job.posted_at,
    }));
    if (!examples.length) { skipped.push({ role: role.id, reason: 'No eligible recent sample' }); continue; }
    const url = campaignUrl(role.name, 'threads');
    const caption = `${target.hook}\n\n${target.tip}\nBrowse ${role.name} roles on our U.S. job portal. Search before creating an account.\n\n${url}`;
    if (caption.length > 500) throw new Error('Threads caption exceeds 500 characters');
    posts.push({
      id: `${date}-${role.id}`, role: role.id, title: role.name,
      approved: false, post_caption: caption,
      career_center_caption: `${role.name} search resource for students and early-career candidates: ${target.tip} Listings include different experience levels; check each requirement. Search without an account: ${campaignUrl(role.name, 'career_center')}`,
      evidence: { checked_at: generated, sample_only: true, examples },
    });
  }
  return {
    version: 1, generated_at: generated,
    expires_at: new Date(now + 7 * DAY).toISOString(),
    publish_enabled: false,
    _about: 'REVIEW ONLY. Not connected to the live rotation. Rebuild and re-review before release. No provider calls, AI generation or customer data.',
    posts, skipped,
  };
}

export async function readCampaignSamples(config, now = Date.now(), request = fetch) {
  const batches = {};
  for (const target of TARGETS) {
    const params = new URLSearchParams({
      select: 'id,job_title,company,location,state_code,canonical_role,country,posted_at,expires_at,closed_at,source,apply_url',
      country: 'eq.us', closed_at: 'is.null', canonical_role: 'eq.' + target.role,
      source: 'not.in.(jobg8,remotive,himalayas)',
      posted_at: 'gte.' + new Date(now - 30 * DAY).toISOString(),
      order: 'posted_at.desc,id.desc', limit: '100',
    });
    const response = await request(config.url + '/rest/v1/pre_scraped_jobs?' + params, {
      headers: { apikey: config.key, Authorization: 'Bearer ' + config.key },
      signal: AbortSignal.timeout(8000), redirect: 'error',
    });
    if (!response.ok) throw new Error(`Catalogue read failed: HTTP ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Expected catalogue row array');
    batches[target.role] = rows;
  }
  return batches;
}

async function main() {
  const window = {};
  runInNewContext(await readFile(new URL('config.js', ROOT), 'utf8'), { window });
  const now = Date.now();
  const feed = buildCampaigns(await readCampaignSamples(window.FJ_CONFIG, now), now);
  const directory = new URL('social/campaigns/', ROOT);
  await mkdir(directory, { recursive: true });
  // Do not overwrite a prior reviewed feed after a failed read.
  await writeFile(new URL('drafts.json', directory), JSON.stringify(feed, null, 2) + '\n');
  console.log(`Prepared ${feed.posts.length} disabled campaign drafts; skipped ${feed.skipped.length}. No publishing.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
