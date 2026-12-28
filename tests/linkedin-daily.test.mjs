import test from 'node:test'; import assert from 'node:assert/strict';
import {pickLinkedInPosts,bold} from '../jobs/linkedin-daily.mjs';
const now=Date.parse('2026-12-28T20:00:00Z');
const page=(role,title,state,stateName,job,n=50)=>({target:{role,title,state,stateName},rows:[job,...Array(n-1).fill({})]});
const job=(id,o={})=>({id,job_title:'Registered Nurse - ICU',company:'Mercy Health',location:'Atlanta, GA',posted_at:'2026-12-27T10:00:00Z',source:'adzuna',...o});
test('builds rule-safe posts from fresh real jobs',()=>{
  const posts=pickLinkedInPosts([
    page('registered-nurse','Registered Nurse','GA','Georgia',job(1)),
    page('registered-nurse','Registered Nurse','TX','Texas',job(2,{source:'jobg8'})),
    page('data-analyst','Data Analyst','NY','New York',job(3,{job_title:'Data Analyst',company:'Acme',posted_at:'2026-12-01T00:00:00Z'})),
    page('data-analyst','Data Analyst','CA','California',job(4,{job_title:'Data Analyst',company:'Jobg8'})),
  ],t=>'/jobs/'+t.role+'/'+t.stateName.toLowerCase()+'/',now);
  assert.equal(posts.length,1);
  const t=posts[0].text;
  assert.ok(t.includes(bold('NOW HIRING: REGISTERED NURSE - ICU')));
  assert.ok(t.includes('🏢 Company: Mercy Health'));
  const url=new URL(posts[0].url);assert.equal(url.pathname,'/results.html');assert.equal(url.searchParams.get('jobId'),'1');assert.equal(url.searchParams.get('source'),'adzuna');assert.equal(url.searchParams.get('mode'),'quick');assert.ok(t.includes(posts[0].url));
  for(const bad of [/straight from/i,/direct from the employer/i,/guarantee/i,/résumé/,/\d[\d,]*\+? (open )?jobs/i]) assert.doesNotMatch(t,bad);
});
