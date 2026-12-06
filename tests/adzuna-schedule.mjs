import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const migration=readFileSync(new URL('../migrations/pending/20261206_adzuna_hour_boundary.sql',import.meta.url),'utf8');
// Pin only the clock source. All migration guards and cron alterations execute
// unchanged in isolated Postgres; no provider or production connection exists.
function at(minute) {
  assert.equal(migration.split('clock_timestamp()').length,2);
  return migration.replace('clock_timestamp()',`timestamptz '2026-12-06 07:${String(minute).padStart(2,'0')}:30+00'`);
}
async function setup(schedule='*/20 * * * *',active=true) {
  const db=new PGlite();
  await db.exec(`create schema cron;
    create table cron.job(jobid bigint primary key,jobname text,schedule text,active boolean,command text);
    create function cron.alter_job(job_id bigint,schedule text) returns void language sql as
      'update cron.job set schedule=$2 where jobid=$1';`);
  await db.query('insert into cron.job values(5,$1,$2,$3,$4)',[
    'fortune-us-coverage-50-all-roles',schedule,active,'unchanged command: budget=1; existing guards; vault reference'
  ]);
  return db;
}
test('move only minute 00; preserve command, active status and other jobs; idempotent',async()=>{
  const db=await setup();
  try {
    await db.exec("insert into cron.job values(2,'job-ingest-us-it-feed-hourly','7 */6 * * *',true,'other unchanged command');");
    const before=(await db.query('select * from cron.job order by jobid')).rows;
    await db.exec(at(31));
    const after=(await db.query('select * from cron.job order by jobid')).rows;
    assert.deepEqual(after[0],before[0]);
    assert.deepEqual(after[1],{...before[1],schedule:'5,20,40 * * * *'});
    await db.exec(at(0)); // already applied: safe no-op, even at boundary
    assert.deepEqual((await db.query('select * from cron.job order by jobid')).rows,after);
  } finally {await db.close();}
});
test('explicit old 0,20,40 schedule is accepted',async()=>{
  const db=await setup('0,20,40 * * * *');
  try {await db.exec(at(6));assert.equal((await db.query('select schedule from cron.job')).rows[0].schedule,'5,20,40 * * * *');}
  finally {await db.close();}
});
test('restricted cron-table reader updates through the supported security-definer API',async()=>{
  const db=await setup();
  try {
    await db.exec(`create role migration_operator;
      grant usage on schema cron to migration_operator;
      grant select on cron.job to migration_operator;
      alter function cron.alter_job(bigint,text) security definer;
      grant execute on function cron.alter_job(bigint,text) to migration_operator;
      set role migration_operator;`);
    await assert.rejects(db.exec('select * from cron.job for update;'),/permission denied/);
    await db.exec(at(31));
    assert.equal((await db.query('select schedule from cron.job')).rows[0].schedule,'5,20,40 * * * *');
  } finally {await db.close();}
});
for(const [label,schedule,active,minute,error] of [
  ['unexpected schedule','*/10 * * * *',true,31,/Unexpected coverage schedule/],
  ['paused job','*/20 * * * *',false,31,/paused/],
  ['minute 00','*/20 * * * *',true,0,/additional call/],
  ['minute 05','*/20 * * * *',true,5,/additional call/],
]) test(`refuse ${label} without modifying the job`,async()=>{
  const db=await setup(schedule,active);
  try {
    const before=(await db.query('select * from cron.job')).rows;
    await assert.rejects(db.exec(at(minute)),error);
    await db.exec('rollback;');
    assert.deepEqual((await db.query('select * from cron.job')).rows,before);
  } finally {await db.close();}
});
test('missing or duplicate target job fails instead of altering another job',async()=>{
  for(const duplicate of [false,true]) {
    const db=await setup();
    try {
      if(duplicate)await db.exec("insert into cron.job select 6,jobname,schedule,active,command from cron.job;");
      else await db.exec('delete from cron.job;');
      await assert.rejects(db.exec(at(31)),/no rows|more than one row/);
    } finally {await db.close();}
  }
});
test('same daily allowance, no activation catch-up, feed slot unchanged',()=>{
  const old=[0,20,40],next=[5,20,40];
  assert.equal(next.length*24,72);
  assert.equal(next.length,old.length);
  for(let minute=6;minute<60;minute++) {
    assert.equal(next.filter(slot=>slot>minute).length,old.filter(slot=>slot>minute).length);
  }
  assert.equal(next.includes(7),false);
  assert.doesNotMatch(migration,/net\.http_post|decrypted_secret|functions\/v1|create\s+(?:or replace\s+)?function/i);
});
const stable=readFileSync(new URL('../migrations/pending/20261206e_adzuna_stable_slots.sql',import.meta.url),'utf8');
test('temporary stable slots reduce calls and retain all request/security settings',async()=>{
 const db=await setup();try{
 const before=(await db.query('select * from cron.job')).rows[0];await db.exec(stable);
 const after=(await db.query('select * from cron.job')).rows[0];assert.deepEqual(after,{...before,schedule:'20,40 * * * *'});
 await db.exec(stable);assert.deepEqual((await db.query('select * from cron.job')).rows[0],after);
 }finally{await db.close();}
});
test('stable-slot migration refuses an unexpected schedule or paused job',async()=>{
 for(const[schedule,active]of[['5,20,40 * * * *',true],['*/20 * * * *',false]]){
 const db=await setup(schedule,active);try{const before=(await db.query('select * from cron.job')).rows;
 await assert.rejects(db.exec(stable),/Unexpected coverage schedule|paused/);await db.exec('rollback;');
 assert.deepEqual((await db.query('select * from cron.job')).rows,before);
 }finally{await db.close();}}
});
test('removing a slot cannot add a call at any application minute',()=>{
 for(let minute=0;minute<60;minute++)assert.ok([20,40].filter(slot=>slot>minute).length<=[0,20,40].filter(slot=>slot>minute).length);
 assert.equal([20,40].length*24+4,52);
 assert.doesNotMatch(stable,/net\.http_post|decrypted_secret|functions\/v1|\bcommand\s*:=/i);
});
