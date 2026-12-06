import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';import{PGlite}from'@electric-sql/pglite';
const sql=readFileSync(new URL('../migrations/pending/20261206c_adzuna_diagnostic_slot.sql',import.meta.url),'utf8');
async function setup(){const db=new PGlite();await db.exec(`create schema cron;create schema net;create schema vault;
 create table cron.job(jobid bigint,jobname text,schedule text,active boolean,command text);
 create table vault.decrypted_secrets(name text,decrypted_secret text,updated_at timestamptz);
 insert into vault.decrypted_secrets values('ingest_secret','FIXTURE-SECRET',now());
 create table requests(body jsonb);
 create function cron.alter_job(job_id bigint,command text) returns void language sql as 'update cron.job set command=$2 where jobid=$1';
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language plpgsql as $$begin insert into requests values(body);return 1;end$$;
 insert into cron.job values(5,'fortune-us-coverage-50-all-roles','*/20 * * * *',true,
 'select net.http_post(url:=''https://normal.example'',headers:=''{}''::jsonb,body:='' {"budget":1,"roles":["normal"]} ''::jsonb,timeout_milliseconds:=300000); -- ingest_adzuna_cooling_roles()');`);return db;}
for(const minute of [20,40])test(`one request at minute${minute}; restore original command before dispatch`,async()=>{
 const db=await setup();try{
 const original=(await db.query('select command from cron.job')).rows[0].command;
 await db.exec(sql.replaceAll('clock_timestamp()',"timestamptz '2026-12-06 08:15:00+00'"));
 const command=(await db.query('select command from cron.job')).rows[0].command;
 // Only replace the scheduled clock condition, not the saved original command.
 await db.exec(command.replaceAll("'2026-12-06 08:15:00+00'",`'2026-12-06 08:${minute}:00+00'`));
 assert.equal((await db.query('select command from cron.job')).rows[0].command,original);
 const rows=(await db.query('select body from requests')).rows;assert.equal(rows.length,1);assert.equal(rows[0].body.budget,1);
 assert.deepEqual(rows[0].body.roles,[minute===20?'technical-program-manager':'normal']);
 if(minute===20){assert.deepEqual(rows[0].body.regions,['NY']);assert.equal(rows[0].body.force,true);}
 await db.exec(original);assert.equal((await db.query('select count(*)::int n from requests')).rows[0].n,2);
 }finally{await db.close();}
});
test('expired preparation refuses to replace the normal command',async()=>{const db=await setup();try{
 const original=(await db.query('select command from cron.job')).rows[0].command;
 await assert.rejects(db.exec(sql.replaceAll('clock_timestamp()',"timestamptz '2026-12-06 08:19:00+00'")),/window has closed/);
 await db.exec('rollback;');assert.equal((await db.query('select command from cron.job')).rows[0].command,original);
 assert.equal((await db.query('select count(*)::int n from requests')).rows[0].n,0);
}finally{await db.close();}});
test('later query-validation slot also substitutes exactly one call and restores the original',async()=>{
 const db=await setup();try{
 const original=(await db.query('select command from cron.job')).rows[0].command;
 const later=readFileSync(new URL('../migrations/pending/20261206d_adzuna_query_validation_slot.sql',import.meta.url),'utf8');
 await db.exec(later.replaceAll('clock_timestamp()',"timestamptz '2026-12-06 08:35:00+00'"));
 const command=(await db.query('select command from cron.job')).rows[0].command;
 await db.exec(command.replaceAll("'2026-12-06 08:35:00+00'","'2026-12-06 08:40:00+00'"));
 assert.equal((await db.query('select command from cron.job')).rows[0].command,original);
 const rows=(await db.query('select body from requests')).rows;assert.equal(rows.length,1);
 assert.deepEqual(rows[0].body.roles,['technical-program-manager']);assert.deepEqual(rows[0].body.regions,['NY']);assert.equal(rows[0].body.budget,1);
 }finally{await db.close();}
});
