// Regression tests for migrations/pending/20261201_audit2_fixes.sql (security audit 2, 2026-11-30).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const SHIM = `create schema if not exists net;
create table net.calls (id bigserial primary key, url text, body jsonb);
create function net.http_post(url text, headers jsonb default '{}', body jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql as $$ insert into net.calls (url, body) values (url, body) returning id $$;
create schema if not exists vault;
create view vault.decrypted_secrets as select 'ingest_secret'::text as name, 'test'::text as decrypted_secret;`;

const CHAIN = ['tests/sql/supabase-shim.sql', 'SHIM',
  'migrations/20261015_ingest_taxonomy.sql', 'migrations/20261015_ingest_catalogue.sql', 'migrations/20261015_ingest_feed.sql',
  'migrations/20261122_partner_clicks.sql', 'migrations/20261122_partner_search_limits.sql',
  ...['20261016_employer_submissions', '20261016_employer_feed_runs', '20261017_employer_domain_checks',
    '20261017_employer_account_deletion', '20261017_employer_search_visibility', '20261017_employer_feed_publish_hardening',
    '20261017_employer_feed_registry_bridge', '20261018_employer_access_hardening', '20261019_employer_pending_account_cleanup',
    '20261019_employer_concurrency_hardening', '20261020_employer_post_actions', '20261021_employer_feed_concurrency_hardening',
    '20261022_employer_paused_post_state', '20261023_employer_refresh_workflow', '20261024_employer_url_conflicts',
    '20261024_employer_routine_post_approval', '20261025_employer_maintenance', '20261026_employer_email_domain_rule',
    '20261027_employer_reviewer_queue_details', '20261107b_account_emails', '20261108_employer_work_email_verify',
    '20261109b_employer_apply_by_email', '20261109c_employer_plus_billing', '20261130_employer_work_email_exact_domain',
    '20261130_public_rpc_hardening', '20261201_audit2_fixes'].map(f => `migrations/pending/${f}.sql`)];

async function database() {
  const db = new PGlite();
  await db.exec(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
  end $$; create table if not exists public.saved_jobs (id int);`);
  for (const f of CHAIN) {
    try { await db.exec(f === 'SHIM' ? SHIM : await readFile(new URL('../' + f, import.meta.url), 'utf8')); }
    catch (error) { throw new Error(`${f}: ${error.message}`, { cause: error }); }
  }
  await db.exec(`create schema t; create table t.ids (name text primary key, id uuid);
    create function t.as(n text, r text) returns void language sql as $$
      select set_config('request.jwt.claim.sub', coalesce((select id::text from t.ids where name = n), ''), false),
             set_config('request.jwt.claims', json_build_object('sub', coalesce((select id::text from t.ids where name = n), ''), 'role', r)::text, false) $$;`);
  return db;
}
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const user = async (db, name, email) => {
  await db.query(`insert into t.ids values ($1, gen_random_uuid())`, [name]);
  await db.query(`insert into auth.users (id, email, email_confirmed_at) select id, $2, now() from t.ids where name = $1`, [name, email]);
};

test('after Employer Plus lapses, only the oldest listings up to the free limit can be renewed', async () => {
  const db = await database();
  const one = async (sql, p = []) => (await db.query(sql, p)).rows[0]?.v;
  await user(db, 'own', 'hr@plusco.example');
  await one(`select t.as('own','authenticated')`);
  const org = await one(`select public.employer_register_org('PlusCo','plusco.example')->>'org_id' as v`);
  await db.query(`update employer_orgs set reviewer_confirmed_at = now() where id = $1`, [org]);
  await db.query(`insert into employer_entitlements (org_id, plan_code, status, paid_through, provider, provider_ref, verified_event_at)
    values ($1, 'employer_plus', 'active', now() + interval '30 days', 'stripe', 'sub_dummy', now())`, [org]);
  const save = async (id, f) => one(`select public.employer_save_post($1, $2, $3::jsonb)->>'id' as v`, [org, id, JSON.stringify(f)]);
  const submit = async id => {
    await db.exec(`update employer_audit set at = now() - interval '2 days' where action = 'auto_approved'`);
    return JSON.parse(await one(`select public.employer_submit_post($1)::text as v`, [id]));
  };
  const base = n => ({ job_title: 'Data Analyst ' + n, canonical_role: 'data-analyst', state_code: 'NJ', city: 'Newark',
    description: 'Build useful dashboards and explain results to our product and operations teams.',
    apply_url: `https://jobs.plusco.example/${n}`, posting_date: day(0), closing_date: day(30) });
  const ids = [];
  for (let n = 0; n < 20; n++) { const id = await save(null, base(n)); assert.equal((await submit(id)).published, true); ids.push(id); }
  await db.query(`update employer_entitlements set status = 'canceled', paid_through = now() - interval '1 minute' where org_id = $1`, [org]);
  assert.equal(await one(`select public.employer_active_limit($1) as v`, [org]), 15);

  // A new post still needs a free slot.
  assert.equal((await submit(await save(null, base(77)))).state, 'upgrade_required');

  // One of the 15 oldest listings can still be updated and renewed.
  await save(ids[3], { posting_date: day(0), closing_date: day(55) });
  const kept = await submit(ids[3]);
  assert.equal(kept.published, true);
  assert.equal(await one(`select expires_at::date::text as v from pre_scraped_jobs where employer_post_id = $1`, [ids[3]]), day(56));

  // A listing above the limit is neither renewed nor repurposed; it runs out at its current expiry.
  const before = (await db.query(`select job_title, expires_at from pre_scraped_jobs where employer_post_id = $1`, [ids[17]])).rows[0];
  await save(ids[17], { job_title: 'Data Analyst renewed', posting_date: day(0), closing_date: day(50) });
  const blocked = await submit(ids[17]);
  assert.equal(blocked.published, false);
  assert.equal(blocked.state, 'upgrade_required');
  const after = (await db.query(`select job_title, expires_at, closed_at from pre_scraped_jobs where employer_post_id = $1`, [ids[17]])).rows[0];
  assert.equal(after.job_title, before.job_title);
  assert.equal(String(after.expires_at), String(before.expires_at));
  assert.equal(after.closed_at, null);
  await db.close();
});

test('public apply page shows only the reviewed email, work mode and closing date', async () => {
  const db = await database();
  const q = async (sql, p = []) => (await db.query(sql, p)).rows;
  await user(db, 'own', 'owner@dummy-employer.com');
  await user(db, 'op', 'op@reviewer.test');
  await db.exec(`insert into public.employer_operators (user_id, note) select id, 'dummy' from t.ids where name = 'op'`);
  await q(`select t.as('own','authenticated')`);
  const org = (await q(`select public.employer_register_org('DummyCo','dummy-employer.com')->>'org_id' as id`))[0].id;
  const post = (await q(`select public.employer_save_post($1, null, $2::jsonb)->>'id' as id`, [org, JSON.stringify({
    job_title: 'QA Analyst', canonical_role: 'software-engineer', state_code: 'NC', city: 'Greenville', work_mode: 'onsite',
    employment_type: 'Full-time', apply_email: 'hr@dummy-employer.com', posting_date: day(0), closing_date: day(20),
    description: 'Reviewed description for the QA analyst role: test plans, regression suites and release sign-off.' })]))[0].id;
  await q(`select public.employer_submit_post($1)`, [post]);
  const review = async action => {
    await q(`select t.as('op','authenticated')`);
    await q(`select public.operator_review_post($1, (select revision from employer_posts where id = $1), $2, 'dummy')`, [post, action]);
  };
  const anon = async () => { await q(`select t.as('','anon')`); return (await q(`select public.employer_apply_info($1) as r`, [post]))[0].r; };
  await review('approve');
  const reviewed = await anon();
  assert.equal(reviewed.apply_email, 'hr@dummy-employer.com');
  assert.equal(reviewed.work_mode, 'onsite');
  assert.equal(reviewed.closing_date, day(20));

  await q(`select t.as('own','authenticated')`);
  await q(`select public.employer_save_post($1, $2, $3::jsonb)`, [org, post,
    JSON.stringify({ apply_email: 'unreviewed@dummy-employer.com', work_mode: 'remote', closing_date: day(45) })]);
  assert.deepEqual(await anon(), reviewed);   // edit not yet reviewed
  await review('reject');
  assert.deepEqual(await anon(), reviewed);   // rejected edit never becomes public

  await q(`select t.as('own','authenticated')`);
  await q(`select public.employer_save_post($1, $2, $3::jsonb)`, [org, post, JSON.stringify({ apply_email: 'jobs@dummy-employer.com' })]);
  await q(`select public.employer_submit_post($1)`, [post]);
  await review('approve');
  assert.equal((await anon()).apply_email, 'jobs@dummy-employer.com');   // approved edit is shown
  await db.close();
});

test('relay and open-signup mail domains cannot verify themselves as a company', async () => {
  const db = await database();
  const register = async (name, email, domain) => {
    await user(db, name, email);
    await db.query(`select t.as($1,'authenticated')`, [name]);
    try { return (await db.query(`select public.employer_register_org('Acme Hiring', $1) as r`, [domain])).rows[0].r; }
    catch (error) { return error.message; }
  };
  for (const domain of ['duck.com', 'mozmail.com', 'protonmail.ch', 'posteo.de', 'usa.com', 'mailinator.com']) {
    assert.equal(await register('u-' + domain, `someone@${domain}`, domain), 'company_email_required', domain);
  }
  assert.equal(await register('gm', 'someone@gmail.com', 'gmail.com'), 'company_email_required');
  assert.equal((await register('real', 'jobs@realco.example', 'realco.example')).status, 'verified');
  // The list is server-side only.
  await db.query(`select t.as('','anon')`);
  await db.exec(`set role anon`);
  await assert.rejects(db.query(`select * from public.employer_open_mail_domains`), /permission denied/);
  await db.exec(`reset role`);
  await db.close();
});

test('log_partner_click accepts Jobg8 clicks only from the server role', async () => {
  const db = await database();
  const key = 'd'.repeat(64);
  const attempt = async (role, claims) => {
    await db.exec(`reset role; set request.headers = '{"user-agent":"Mozilla/5.0"}'; set request.jwt.claims = '${claims}'; set role ${role}`);
    const ok = (await db.query(`select public.log_partner_click('jobg8','organic','search','',$1,'us') as ok`, [key])).rows[0].ok;
    await db.exec('reset role');
    return ok;
  };
  await db.exec(`grant execute on function public.log_partner_click(text,text,text,text,text,text) to service_role`);
  assert.equal(await attempt('anon', '{"role":"anon"}'), false);
  assert.equal(await attempt('authenticated', '{"role":"authenticated"}'), false);
  assert.equal(await attempt('anon', '{}'), false);
  assert.equal(await attempt('anon', ''), false);
  assert.equal(await attempt('service_role', '{"role":"service_role"}'), true);
  // WhatJobs clicks from visitors still work.
  await db.exec(`set request.jwt.claims = '{"role":"anon"}'; set role anon`);
  assert.equal((await db.query(`select public.log_partner_click('whatjobs','organic','search','',$1,'us') as ok`, [key])).rows[0].ok, true);
  await db.exec('reset role');
  await db.close();
});
