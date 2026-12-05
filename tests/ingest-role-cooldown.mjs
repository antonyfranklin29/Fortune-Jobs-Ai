import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {roleCooldowns} from '../supabase/functions/job-ingest/role-cooldown.mjs';
import {planRequests} from '../supabase/functions/job-ingest/lib.mjs';

const now = new Date('2026-12-05T05:00:00Z');
const failures = ['AL', 'CA', 'TX'].map(state => ({source: 'adzuna', canonical_role: 'home-health-aide',
  state_code: state, last_error: 'source_503', last_failure_at: '2026-12-05T04:00:00Z', last_success_at: null}));
test('transient multi-state failures cool a role; one state, 400s and other providers do not', () => {
  assert.equal(roleCooldowns(failures, now).get('home-health-aide'), '2026-12-05T10:00:00.000Z');
  for (const rows of [failures.slice(1), failures.map(row => ({...row, state_code: 'AL'})),
    failures.map(row => ({...row, last_error: 'source_400'})), failures.map(row => ({...row, source: 'usajobs'}))])
    assert.equal(roleCooldowns(rows, now).size, 0);
});
test('cooldown expires and a later successful state clears it immediately', () => {
  assert.equal(roleCooldowns(failures, new Date('2026-12-05T10:00:00Z')).size, 0);
  assert.equal(roleCooldowns([...failures, {source: 'adzuna', canonical_role: 'home-health-aide',
    state_code: 'NJ', last_success_at: '2026-12-05T04:30:00Z'}], now).size, 0);
});
test('never-attempted cells sort deterministically by shortage then name', () => {
  const args = {cells: new Map(), roles: [{id: 'z'}, {id: 'a'}], regions: [{code: 'TX'}, {code: 'AL'}], target: 50, budget: 4, now};
  assert.deepEqual(planRequests(args).plan.map(row => `${row.role}:${row.region}`), ['a:AL', 'a:TX', 'z:AL', 'z:TX']);
});
test('SQL guard matches JS and patches only the known scheduler, idempotently', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table ingest_cells(source text, canonical_role text, state_code text, last_error text, last_failure_at timestamptz, last_success_at timestamptz);
      create schema cron; create table cron.job(jobid bigint, jobname text, command text);
      insert into cron.job values (1, 'fortune-us-coverage-50-all-roles', 'select c.role_id from ingest_coverage c where c.fresh_distinct < 50 order by c.role_id limit 1');
      create function cron.alter_job(job_id bigint, command text) returns void language sql as
      'update cron.job set command = $2 where jobid = $1';`);
    const migration = readFileSync(new URL('../migrations/pending/20261205_adzuna_role_cooldown.sql', import.meta.url), 'utf8');
    await db.exec(migration);
    await db.exec(migration);
    const actualNow = new Date();
    const current = failures.map(row => ({...row, last_failure_at: new Date(+actualNow - 3600000).toISOString()}));
    for (const row of current) await db.query('insert into ingest_cells values ($1,$2,$3,$4,$5,$6)', Object.values(row));
    const result = await db.query('select role_id from ingest_adzuna_cooling_roles()');
    assert.deepEqual(result.rows.map(row => row.role_id), [...roleCooldowns(current, actualNow).keys()]);
    const [{command}] = (await db.query('select command from cron.job')).rows;
    assert.equal(command.match(/ingest_adzuna_cooling_roles/g).length, 1);
    assert.match(command, /order by c.role_id limit 1$/);
    await db.exec("update ingest_cells set last_success_at = now();");
    assert.equal((await db.query('select * from ingest_adzuna_cooling_roles()')).rows.length, 0);
    await db.exec("update cron.job set command = 'unexpected version';");
    await assert.rejects(db.exec(migration), /Unexpected scheduler predicate/);
  } finally { await db.close(); }
});
