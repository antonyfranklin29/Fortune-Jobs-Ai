import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir,copyFile,readFile,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,dirname,resolve,sep,basename} from 'node:path';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';
const source=fileURLToPath(new URL('../',import.meta.url));
test('full generator publishes every demand type, valid sitemap/llms links, retains thin pages, and restores indexing after recovery',async()=>{
 const root=await mkdtemp(join(tmpdir(),'fortune-seo-test-'));
 try{
  await copyFile(join(source,'index.html'),join(root,'index.html'));
  for(const name of ['scripts/build-job-seo.mjs','scripts/seo-freshness.mjs','jobs/editorial.mjs','jobs/catalogue.mjs','jobs/geo.mjs','jobs/demand.mjs','jobs/top-answers.mjs','jobs/linkedin-daily.mjs','jobs/levels.mjs','jobs/h1b.mjs','config/care-sectors.json','config/job-roles.json','config/us-regions.json','config/h1b-soc-roles.json','config.js','application-tracker.html','sitemap.xml','llms.txt','react/src/shared/applyUrl.js']){const dest=join(root,name);await mkdir(dirname(dest),{recursive:true});await copyFile(join(source,name),dest);}
  const jobs=Array.from({length:45},(_,i)=>({id:i+1,canonical_role:'data-analyst',job_title:i<6?'Junior Data Analyst':i===44?'Data Analyst Intern':'Data Analyst',company:'Example '+i+' Inc.',country:'us',location:'Austin, TX',state_code:'TX',is_remote:true,posted_at:'2020-01-01',apply_url:'https://whatjobs.test/'+i+'?sig=a%2fb+X',source:'whatjobs',salary:'$100,000/year',closed_at:null}));
  const stats=Array.from({length:6},(_,i)=>({employer_key:'example '+i+' inc',employer_name:'Example '+i+' Inc.',state_code:'TX',soc_code:'15-2051',role_id:'data-analyst',fiscal_year:2026,certified_lcas:1,median_wage_annual:100000,updated_at:'2026-11-24T00:00:00+00:00'}));
  const input=join(root,'fixture.json'),runner=join(root,'run.mjs');
  const expiresAt = new Date(Date.now()+86_400_000).toISOString();
  const posting={...jobs[6],id:501,source:'employer_direct',is_remote:false,expires_at:expiresAt,
   job_description:'Analyze customer trends, maintain our reports and present findings to the product team.'};
  const activePosting={...posting,id:502,apply_url:'https://employer.test/second-posting'};
  await writeFile(input,JSON.stringify({jobs,stats,postings:[posting,activePosting]}));
  const restoredPath='/jobs/data-analyst/ohio/';
  const postingPath='/jobs/posting/501/';
  const manual=join(root,'jobs/posting/503/index.html');
  await mkdir(dirname(manual),{recursive:true});
  await writeFile(manual,'<!doctype html><html>Handwritten page</html>');
  await writeFile(join(root,'jobs/restore-published-seo.json'),JSON.stringify([restoredPath,postingPath]));
  await writeFile(runner,`import {readFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';const fixture=JSON.parse(await readFile(${JSON.stringify(input)},'utf8'));globalThis.fetch=async value=>{const url=new URL(value);if(url.pathname==='/rest/v1/h1b_data_state')return Response.json([{latest_full_fy:2026,current_fy:2027,updated_at:'2026-11-24T00:00:00+00:00'}]);if(url.pathname==='/rest/v1/h1b_employer_stats')return Response.json(fixture.stats);if(url.pathname!=='/rest/v1/pre_scraped_jobs')throw Error('Unexpected network request');return Response.json(url.searchParams.get('source')==='eq.employer_direct'?fixture.postings:fixture.jobs.filter(job=>job.closed_at==null));};process.argv[1]=${JSON.stringify(join(root,'scripts/build-job-seo.mjs'))};await import(pathToFileURL(process.argv[1]));`);
  const run=(...args)=>execFileSync(process.execPath,[runner,...args],{stdio:'pipe'});run();
  const manifest=JSON.parse(await readFile(join(root,'jobs/demand-pages.json'),'utf8'));assert.equal(manifest.paths.length,12);
  for(const path of manifest.paths){const html=await readFile(join(root,path,'index.html'),'utf8');assert(html.includes('FAQPage'));assert(!html.includes('JobPosting'));}
  const existingPage=join(root,'jobs/data-analyst/texas/index.html');
  const sized=await readFile(existingPage,'utf8');
  const oldLogo='<img src="/favicon.svg" alt="">';
  const sizedLogo='<img src="/favicon.svg" width="36" height="36" alt="">';
  assert(sized.includes(sizedLogo));
  const savedFreshness=await readFile(join(root,'jobs/seo-freshness.json'),'utf8');
  await writeFile(existingPage,sized.replace(sizedLogo,oldLogo));
  run();
  assert.equal(await readFile(existingPage,'utf8'),sized);
  assert.equal(await readFile(join(root,'jobs/seo-freshness.json'),'utf8'),savedFreshness);
  const h1b=await readFile(join(root,'h1b/index.html'),'utf8');assert(h1b.includes('6 employers'));assert(!h1b.includes('(0)'));
  const entry=await readFile(join(root,'jobs/entry-level/index.html'),'utf8');assert(entry.includes('6 jobs + 1 internship'));assert(entry.includes('Browse roles and locations'));
  const llms=await readFile(join(root,'llms.txt'),'utf8');for(const path of ['/jobs/remote/','/jobs/entry-level/','/salaries/','/h1b/'])assert(llms.includes('https://fortunejobsai.com'+path));
  const restored=await readFile(join(root,restoredPath,'index.html'),'utf8');
  assert.match(restored,/<meta name="robots" content="noindex,follow">/);
  assert(restored.includes('href="https://fortunejobsai.com'+restoredPath+'"'));
  const sitemap=await readFile(join(root,'sitemap.xml'),'utf8');for(const path of manifest.paths)assert(sitemap.includes('<loc>https://fortunejobsai.com'+path+'</loc><lastmod>'));
  assert(!sitemap.includes('<loc>https://fortunejobsai.com'+restoredPath+'</loc>'));
  assert(sitemap.includes('<loc>https://fortunejobsai.com'+postingPath+'</loc>'));
  assert((await readFile(join(root,postingPath,'index.html'),'utf8')).includes('data-job-page="posting"'));
  const beforeSelected=await readFile(join(root,'jobs/seo-freshness.json'),'utf8');
  assert.throws(()=>run('--only-priority'),error=>String(error.stderr).includes('selected page no longer meets'));
  assert.equal(await readFile(join(root,'sitemap.xml'),'utf8'),sitemap);
  assert.equal(await readFile(join(root,'jobs/seo-freshness.json'),'utf8'),beforeSelected);
  assert.equal(await readFile(join(root,'jobs/entry-level/index.html'),'utf8'),entry);
  const expired={...posting,expires_at:'2020-01-02'};
  const thinInput={jobs:jobs.slice(0,4),stats:stats.slice(0,4),postings:[expired,activePosting]};
  await writeFile(input,JSON.stringify(thinInput));
  assert.match(run().toString(),/Removed unavailable generated posting: \/jobs\/posting\/501\//);
  await assert.rejects(readFile(join(root,postingPath,'index.html')), {code:'ENOENT'});
  assert((await readFile(join(root,'jobs/posting/502/index.html'),'utf8')).includes('data-job-page="posting"'));
  assert((await readFile(manual,'utf8')).includes('Handwritten page'));
  assert.equal(JSON.parse(await readFile(join(root,'jobs/demand-pages.json'),'utf8')).paths.length,0);
  const retained=['/jobs/remote/','/jobs/entry-level/','/salaries/','/h1b/','/jobs/data-analyst/texas/','/salaries/data-analyst/texas/'];
  for(const path of retained){
   const html=await readFile(join(root,path,'index.html'),'utf8');
   assert.match(html,/<meta name="robots" content="noindex,follow">/);
   assert(html.includes('href="/jobs/"'));
   assert(!html.includes('JobPosting'));
   assert(!html.includes('FAQPage'));
  }
  const thin=await readFile(join(root,'jobs/data-analyst/austin-tx/index.html'),'utf8');assert(thin.includes('noindex,follow'));
  const after=await readFile(join(root,'sitemap.xml'),'utf8');
  for(const path of retained)assert(!after.includes('<loc>https://fortunejobsai.com'+path+'</loc>'));
  assert(!after.includes('<loc>https://fortunejobsai.com'+postingPath+'</loc>'));
  assert(!JSON.parse(await readFile(join(root,'jobs/seo-freshness.json'),'utf8'))[postingPath]);
  await writeFile(input,JSON.stringify({...thinInput,jobs,stats}));run();
  await assert.rejects(readFile(join(root,postingPath,'index.html')), {code:'ENOENT'});
  const recovered=await readFile(join(root,'sitemap.xml'),'utf8');
  for(const path of retained){
   assert(recovered.includes('<loc>https://fortunejobsai.com'+path+'</loc>'));
   assert(!(await readFile(join(root,path,'index.html'),'utf8')).includes('noindex,follow'));
  }
 }finally{
  // Windows-safe cleanup: only the freshly allocated task-specific temp directory.
  assert(resolve(root).startsWith(resolve(tmpdir())+sep) && basename(root).startsWith('fortune-seo-test-'));
  await rm(root,{recursive:true,force:true});
 }
});
