// Execution requires the security-audit skill's OS sandbox. Not run on the host.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('visitors cannot bypass Jobg8 admission through either SQL logging door; WhatJobs remains supported',async()=>{
 const db=new PGlite();
 try{
  await db.exec('create role anon;create role authenticated;create role service_role;create table saved_jobs(id int);');
  for(const path of ['migrations/20261122_partner_clicks.sql','migrations/20261122_partner_search_limits.sql','migrations/pending/20261130_partner_click_authority.sql'])await db.exec(readFileSync(path,'utf8'));
  await db.exec(`set request.headers='{"user-agent":"Mozilla/5.0"}';`);
  const hash='a'.repeat(64),client='b'.repeat(64);
  await db.query('insert into partner_search_limits values($1,now(),30)',[client]);
  await db.exec('set role service_role');
  assert.equal((await db.query('select partner_search_admit($1) ok',[client])).rows[0].ok,false);
  const publicClick=partner=>db.query("select log_partner_click($1,'organic','search','',$2,'us') ok",[partner,hash]);
  const jobg8Click=()=>db.query("select log_jobg8_click('jobg8','organic','search','',$1,'us') ok",[hash]);
  for(const role of ['anon','authenticated']){
   await db.exec('reset role;set role '+role);
   assert.equal((await publicClick('jobg8')).rows[0].ok,false);
   await assert.rejects(jobg8Click(),/permission denied/);
   await assert.rejects(db.query("select partner_click_write_internal('jobg8','organic','search','',$1,'us')",[hash]),/permission denied/);
   await assert.rejects(db.query('select * from partner_clicks'),/permission denied/);
  }
  await db.exec('reset role;set role anon');assert.equal((await publicClick('whatjobs')).rows[0].ok,true);
  await db.exec('reset role;set role service_role');assert.equal((await jobg8Click()).rows[0].ok,true);
  await db.exec('reset role');assert.equal((await db.query("select count(*)::int n from partner_clicks where partner='jobg8'")).rows[0].n,1);
  await db.exec('set role service_role');
  assert.equal((await db.query("select log_jobg8_click('jobg8','organic','search','','invalid-hash','us') ok")).rows[0].ok,false);
  await db.exec(`reset role;set request.headers='{"user-agent":"curl/8"}';set role service_role`);
  assert.equal((await jobg8Click()).rows[0].ok,false);
  await db.exec('reset role;set role anon');assert.equal((await publicClick('whatjobs')).rows[0].ok,false);
  await db.exec(`reset role;set request.headers='{"user-agent":"Mozilla/5.0"}'`);
  // Both wrappers retain the same global bucket, validation and bot filtering.
  await db.exec('update partner_click_buckets set hits=300;set role service_role');assert.equal((await jobg8Click()).rows[0].ok,false);
  await db.exec('reset role');await db.exec(readFileSync('migrations/rollback/20261130_partner_click_authority.sql','utf8'));
  await db.exec('update partner_click_buckets set hits=0;set role anon');assert.equal((await publicClick('jobg8')).rows[0].ok,true);
 }finally{await db.close();}
});
