import test from 'node:test';
import assert from 'node:assert/strict';
import {focusedSearch,renderDemand,renderArea,updateSelectedLastmods,selectiveDiscoveryPaths} from '../scripts/build-job-seo.mjs';
import {freshness} from '../scripts/seo-freshness.mjs';

const decode=s=>s.replaceAll('&amp;','&');
const params=html=>new URL(decode(html.match(/href="([^"]+results.html[^\"]+)"/)[1]),'https://fortunejobsai.com').searchParams;
test('Virginia entry landing preserves role, state and experience and keeps resume optional',()=>{
 const model={path:'/jobs/entry-level/software-engineer/virginia/',title:'Software Engineer',state:'VA',stateName:'Virginia',kind:'entry-level'};
 const html=focusedSearch(model),p=params(html);
 assert.equal(p.get('q'),'Software Engineer');assert.equal(p.get('state_code'),'VA');assert.equal(p.get('location'),'Virginia');assert.equal(p.get('location_scope'),'region');assert.equal(p.get('experience'),'Entry level');assert.equal(p.get('country'),'us');
 assert.match(html,/without an account or resume/);assert.match(html,/differ from this dated catalogue snapshot/);
});
test('national entry and salary searches preserve intent without inventing a salary filter',()=>{
 const entry=params(focusedSearch({path:'/jobs/entry-level/data-analyst/',title:'Data Analyst',kind:'entry-level'}));
 assert.equal(entry.get('experience'),'Entry level');assert.equal(entry.has('location'),false);
 const salary=params(focusedSearch({path:'/salaries/machine-learning-engineer/',title:'Machine Learning Engineer',kind:'salary'}));
 assert.equal(salary.has('experience'),false);assert.equal(salary.has('salary'),false);assert.equal(salary.get('q'),'Machine Learning Engineer');
 assert.equal(focusedSearch({path:'/jobs/unselected/',title:'Unselected'}),'');
});

test('entry editorial facts exclude separately labelled internships just like the opening count',()=>{
 const rows=[{job_title:'Junior Data Analyst',company:'Example A'},{job_title:'Data Analyst Intern',company:'Example B'}];
 const html=renderDemand({path:'/jobs/entry-level/data-analyst/',h1:'Entry-level Data Analyst jobs',title:'Data Analyst',role:'data-analyst',kind:'entry-level',answer:'One job plus one separately labelled internship.',rows,faq:[]},'2026-12-08');
 assert.match(html,/1 listing from 1 distinct advertised company name/);
 assert.doesNotMatch(html,/2 listings from 2 distinct/);
 assert.match(html,/Internship/);
});
test('nursing state page offers a state-wide recent search and keeps original Apply URL unchanged',()=>{
 const url='https://whatjobs.test/view?sig=a%2fb+X';
 const rows=Array.from({length:5},(_,i)=>({id:i,job_title:'Registered Nurse',company:'Example',location:'Pittsburgh, PA',salary:'$50/hour',apply_url:url+'/'+i,source:'whatjobs'}));
 const html=renderArea({role:'registered-nurse',title:'Registered Nurse',state:'PA',stateName:'Pennsylvania'},rows,new Set(),'2026-12-08');
 assert.equal(params(html).get('location'),'Pennsylvania');assert.equal(params(html).get('state_code'),'PA');assert.ok(html.includes(url+'/0'));assert.ok(!html.includes('JobPosting'));
});
test('California social landing keeps the role and state when opening Quick Match',()=>{
 const html=renderArea({role:'software-engineer',title:'Software Engineer',state:'CA',stateName:'California'},[],new Set(),'2026-12-21');
 const q=params(html);
 assert.equal(q.get('q'),'Software Engineer');
 assert.equal(q.get('location'),'California');
 assert.equal(q.get('location_scope'),'region');
 assert.equal(q.get('region'),'California');
 assert.equal(q.get('state_code'),'CA');
});
test('selected refresh preserves every unrelated sitemap date and fails closed on missing pages',()=>{
 const xml='<urlset><url><loc>https://fortunejobsai.com/salaries/data-analyst/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://fortunejobsai.com/jobs/</loc><lastmod>2026-11-30</lastmod></url></urlset>';
 const next=updateSelectedLastmods(xml,{'/salaries/data-analyst/':{lastmod:'2026-12-08'}});
 assert.match(next,/2026-12-08/);assert.match(next,/<loc>https:\/\/fortunejobsai.com\/jobs\/<\/loc><lastmod>2026-11-30<\/lastmod>/);
 assert.throws(()=>updateSelectedLastmods(xml,{'/missing/':{lastmod:'2026-12-08'}}),/missing/);
 const prev=freshness(null,'<h1>Useful content</h1><p>Updated 2026-12-08</p>','2026-12-08');
 assert.equal(freshness(prev,'<h1>Useful content</h1><p>Updated 2026-12-09</p>','2026-12-09').lastmod,'2026-12-08');
});

test('partial refresh cannot link a newly eligible nonselected page that was not written',()=>{
 const paths=selectiveDiscoveryPaths(new Set(['/jobs/entry-level/software-engineer/','/jobs/entry-level/software-engineer/virginia/','/jobs/entry-level/software-engineer/texas/']),new Set(['/jobs/entry-level/software-engineer/']));
 assert(paths.has('/jobs/entry-level/software-engineer/virginia/'));
 assert(!paths.has('/jobs/entry-level/software-engineer/texas/'));
 const html=renderDemand({path:'/jobs/entry-level/software-engineer/',h1:'Entry-level jobs',title:'Software Engineer',role:'software-engineer',kind:'entry-level',answer:'Dated evidence.',rows:[],faq:[],children:[{path:'/jobs/entry-level/software-engineer/texas/',h1:'Texas jobs',rows:[]}]},'2026-12-08',paths);
 assert(!html.includes('href="/jobs/entry-level/software-engineer/texas/"'));
});
