import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const migration=readFileSync(new URL('../migrations/pending/20261207_ml_coverage_priority.sql',import.meta.url),'utf8');
const rollback=readFileSync(new URL('../migrations/pending/20261207_ml_coverage_priority_rollback.sql',import.meta.url),'utf8');
const original=`select c.state,c.role_id from public.ingest_coverage c
left join public.ingest_cells r on r.state_code=c.state and r.canonical_role=c.role_id and r.source='adzuna'
where c.fresh_distinct < 50 and coalesce(r.next_due_at,'-infinity'::timestamptz)<=now()
order by (c.role_id in ('customer-service-representative','human-resources-manager','marketing-manager','product-manager',
                      'project-manager','registered-nurse','sales-representative','accountant')),
         (c.state = 'DC'), r.last_attempt_at nulls first, c.fresh_distinct desc,c.role_id,c.state limit 1`;
const at=(sql,time)=>sql.replace(/now\(\)/g,`timestamptz '${time}'`);
// Pin the installation guard only: never freeze the clock inside stored cron SQL.
const installAt=time=>migration.replace('if now() >=',`if timestamptz '${time}' >=`);
async function setup(schedule='20,40 * * * *',active=true,command=original){
 const db=new PGlite();
 await db.exec(`create schema cron;create table cron.job(jobid bigint,jobname text,schedule text,active boolean,command text);
 create function cron.alter_job(job_id bigint,command text) returns void language sql as 'update cron.job set command=$2 where jobid=$1';
 create table ingest_coverage(state text,role_id text,fresh_distinct integer);
 create table ingest_cells(state_code text,canonical_role text,source text,next_due_at timestamptz,last_attempt_at timestamptz);`);
 await db.query('insert into cron.job values(5,$1,$2,$3,$4)',['fortune-us-coverage-50-all-roles',schedule,active,command]);
 await db.exec("insert into cron.job values(2,'job-ingest-us-it-feed-hourly','7 */6 * * *',true,'untouched feed budget 1');");
 return db;
}
async function command(db){return(await db.query('select command from cron.job where jobid=5')).rows[0].command;}
test('priority patches only the order, preserves all job settings, is idempotent and rolls back exactly',async()=>{
 const db=await setup();try{
  const before=(await db.query('select * from cron.job order by jobid')).rows;
  await db.exec(installAt('2026-12-07 20:10:00+00'));
  const changed=await command(db);assert(changed.includes('fja_ml_priority_20261207_start'));
  const after=(await db.query('select * from cron.job order by jobid')).rows;
  assert.deepEqual(after[0],before[0]);assert.deepEqual({...after[1],command:original},before[1]);
  assert(changed.startsWith(original.split('order by')[0]));
  await db.exec(installAt('2026-12-07 20:10:00+00'));assert.equal(await command(db),changed);
  await db.exec(rollback);assert.equal(await command(db),original);
  await db.exec(rollback);assert.equal(await command(db),original);
 }finally{await db.close();}
});
test('ML wins only its 12 daily slots, falls back outside the window and preserves DC/non-IT order',async()=>{
 const db=await setup();try{
  await db.exec(installAt('2026-12-07 20:10:00+00'));
  await db.exec(`insert into ingest_coverage values ('CA','machine-learning-engineer',38),('CA','software-engineer',40),('DC','machine-learning-engineer',2),('CA','accountant',40);
  insert into ingest_cells values ('CA','machine-learning-engineer','adzuna','2026-12-01','2026-12-01'),('CA','software-engineer','adzuna','2026-12-01','2026-11-01');`);
  const q=await command(db);let wins=0;
  for(let hour=0;hour<24;hour++)for(const minute of[20,40]){
   const chosen=(await db.query(at(q,`2026-12-08 ${String(hour).padStart(2,'0')}:${minute}:02+00`))).rows[0];
   if(chosen.role_id==='machine-learning-engineer'){wins++;assert.equal(chosen.state,'CA');}
   else assert.equal(chosen.role_id,'software-engineer');
  }
  assert.equal(wins,12);
  assert.equal((await db.query(at(q,'2026-12-14 00:20:02+00'))).rows[0].role_id,'software-engineer');
  await db.exec("delete from ingest_coverage where state='CA' and role_id='machine-learning-engineer';");
  assert.equal((await db.query(at(q,'2026-12-08 02:20:02+00'))).rows[0].role_id,'software-engineer');
 }finally{await db.close();}
});
test('target reached, future due time and empty pool never cause a forced ML call',async()=>{
 const db=await setup();try{
  await db.exec(installAt('2026-12-07 20:10:00+00'));
  await db.exec("insert into ingest_coverage values('CA','machine-learning-engineer',50),('NY','machine-learning-engineer',20);insert into ingest_cells values('NY','machine-learning-engineer','adzuna','2026-12-20',null);");
  assert.deepEqual((await db.query(at(await command(db),'2026-12-08 02:20:02+00'))).rows,[]);
 }finally{await db.close();}
});
test('unexpected schedule, paused job, changed order and expired installation fail closed',async()=>{
 for(const[schedule,active,cmd,time]of[['*/10 * * * *',true,original,'2026-12-07'],['20,40 * * * *',false,original,'2026-12-07'],['20,40 * * * *',true,'unexpected command','2026-12-07'],['20,40 * * * *',true,original,'2026-12-14']]){
  const db=await setup(schedule,active,cmd);try{
   await assert.rejects(db.exec(installAt(time)),/Unexpected|paused|expired/);await db.exec('rollback;');assert.equal(await command(db),cmd);
  }finally{await db.close();}
 }
});
test('neither migration introduces a provider request, budget, secret or scheduled execution',()=>{
 for(const sql of[migration,rollback])assert.doesNotMatch(sql,/net\.http_post|decrypted_secret|functions\/v1|cron\.schedule\(|\bbudget\s*[:=]|\bschedule\s*:=/i);
});
