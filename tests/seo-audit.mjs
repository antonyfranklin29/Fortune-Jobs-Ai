import {test} from 'node:test';import assert from 'node:assert/strict';
import {inspect,graphReport,sitemapEntries,robotsBlocked,audit} from '../scripts/seo-audit.mjs';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {freshness} from '../scripts/seo-freshness.mjs';
import {addSitemapUrls} from '../scripts/build-job-seo.mjs';
const page=(path,links=[])=>({path,mainText:'Useful unique content',title:path,links,issues:[]});
test('raw HTML detects non-self canonical, mismatched FAQ and JS-only shells',()=>{
 const p=inspect('<html><head><title>Useful sample job search</title><link rel="canonical" href="https://fortunejobsai.com/wrong/"><script type="application/ld+json">{"@type":"FAQPage","mainEntity":[{"name":"Missing question","acceptedAnswer":{"text":"Missing answer"}}]}</script></head><body><div id="root"></div></body></html>','https://fortunejobsai.com/jobs/');
 for(const code of ['canonical_not_self','faq_not_in_html','h1_count','little_crawler_content'])assert(p.issues.includes(code));
});
test('graph counts incoming links, home aliases, orphans and depth without counting self links',()=>{
 const rows=graphReport([page('/',['/jobs/']),page('/jobs/',['/role/']),page('/role/',['/state/']),page('/state/',['/city/']),page('/city/'),page('/alone/',['/alone/'])]);
 assert.equal(rows.find(p=>p.path==='/city/').depth,4);assert.equal(rows.at(-1).depth,null);assert.deepEqual(rows.at(-1).inbound,[]);
});
test('sitemap dates and longest matching robots rules are read',()=>{
 assert.deepEqual(sitemapEntries('<url><loc>https://fortunejobsai.com/jobs/</loc><lastmod>2026-11-24</lastmod></url>'),[{url:'https://fortunejobsai.com/jobs/',lastmod:'2026-11-24'}]);
 const robots='User-agent: *\nDisallow: /private/\nAllow: /private/public/';assert(robotsBlocked('/private/a',robots));assert(!robotsBlocked('/private/public/a',robots));
});
test('freshness ignores clock-only rebuilds, catches hidden job replacement and salary/template edits',()=>{
 const html='<h1>Data Analyst</h1><p>Updated November 24, 2026</p>';const rows=[{id:1,company:'A',posted_at:'2026-11-01',salary:'$100,000'}];
 const first=freshness(null,html,'2026-11-24',rows);
 assert.equal(freshness(first,html.replace('24,','25,'),'2026-11-25',rows).lastmod,'2026-11-24');
 const withRecent=freshness(null,html+'<p>1 posted in the last 7 days · 2 employers hiring</p>','2026-11-24',rows);
 assert.equal(freshness(withRecent,html+'<p>2 employers hiring</p>','2026-11-25',rows).lastmod,'2026-11-24');
 assert.equal(freshness(first,html,'2026-11-25',[{...rows[0],id:2}]).lastmod,'2026-11-25');
 assert.equal(freshness(first,html,'2026-11-25',[{...rows[0],salary:'$110,000'}]).lastmod,'2026-11-25');
 assert.equal(freshness(first,html+'<p>Changed useful explanation</p>','2026-11-25',rows).lastmod,'2026-11-25');
 assert.equal(freshness(first,html,'2026-11-25',[{...rows[0],updated_at:'2026-11-25'}]).lastmod,'2026-11-24');
});

test('static tool sitemap dates use their content record instead of the daily build date',()=>{const xml=addSitemapUrls('<urlset></urlset>',['/application-tracker.html'],'2026-11-25',{'/application-tracker.html':{lastmod:'2026-11-24'}});assert(xml.includes('<lastmod>2026-11-24</lastmod>'));assert(!xml.includes('2026-11-25'));});

test('live audit rechecks a transient GET once and records recovery without false broken links',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fja-seo-recovery-'));
 const calls=new Map();
 const fetchImpl=async url=>{
  const path=new URL(url).pathname;calls.set(path,(calls.get(path)||0)+1);
  if(path==='/sitemap.xml')return new Response('<urlset><url><loc>https://fortunejobsai.com/</loc></url><url><loc>https://fortunejobsai.com/jobs/</loc></url></urlset>');
  if(path==='/robots.txt')return new Response('User-agent: *\nAllow: /');
  if(path==='/jobs/'&&calls.get(path)===1)return new Response('Unavailable',{status:503});
  return new Response(`<html><head><title>Useful search page for job seekers</title><link rel="canonical" href="${url}"></head><body><h1>Job portal</h1><a href="/jobs/">Browse jobs</a><p>${'Useful content. '.repeat(50)}</p></body></html>`);
 };
 try{
  const report=await audit({fetchImpl,output:join(dir,'audit')});
  assert.equal(calls.get('/jobs/'),2);
  assert.deepEqual(report.recoveries,[{path:'/jobs/',initialStatus:503,finalStatus:200,attempts:2}]);
  assert(!report.pages.some(p=>p.issues.includes('broken_internal_link')||p.issues.includes('http_status')));
  assert((await readFile(join(dir,'audit.md'),'utf8')).includes('1 public GETs recovered'));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('live audit bounds transient retries and respects rate limits, missing pages and Retry-After',async()=>{
 for(const [status,headers,expectedCalls] of [[503,{},2],[502,{},2],[504,{},2],[429,{},1],[404,{},1],[503,{'Retry-After':'120'},1]]){
  const dir=await mkdtemp(join(tmpdir(),'fja-seo-bounded-'));let attempts=0;
  const fetchImpl=async url=>{
   const path=new URL(url).pathname;
   if(path==='/sitemap.xml')return new Response('<urlset><url><loc>https://fortunejobsai.com/</loc></url></urlset>');
   if(path==='/robots.txt')return new Response('');
   if(path==='/'){attempts++;return new Response('Unavailable',{status,headers});}
   return new Response('Not found',{status:404});
  };
  try{const report=await audit({fetchImpl,maxPages:1,output:join(dir,'audit')});assert.equal(attempts,expectedCalls,String(status));assert.equal(report.pages[0].status,status);assert.deepEqual(report.recoveries,[]);}finally{await rm(dir,{recursive:true,force:true});}
 }
});

test('a network interruption receives only one recheck',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fja-seo-network-'));let attempts=0;
 try{
  const report=await audit({maxPages:1,output:join(dir,'audit'),fetchImpl:async url=>{
   const path=new URL(url).pathname;
   if(path==='/sitemap.xml')return new Response('<urlset><url><loc>https://fortunejobsai.com/</loc></url></urlset>');
   if(path==='/robots.txt')return new Response('');
   attempts++;throw new Error('mock network interruption');
  }});
  assert.equal(attempts,2);assert.equal(report.pages[0].status,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('local audits check sitemap entries beyond the public crawl cap',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fja-seo-full-'));
 try{
  const paths=Array.from({length:1501},(_,index)=>'/listing-'+index+'.html');
  const entries=paths.map(path=>'<url><loc>https://fortunejobsai.com'+path+'</loc></url>').join('');
  await writeFile(join(dir,'sitemap.xml'),'<urlset>'+entries+'</urlset>');
  await writeFile(join(dir,'listing-1500.html'),'<html><body><h1>Last sitemap page</h1></body></html>');
  const report=await audit({root:dir,output:join(dir,'audit')});
  assert.equal(report.sitemapPathsChecked,1501);
  assert.equal(report.truncated,false);
  assert.equal(report.pages.find(page=>page.path==='/listing-1500.html')?.status,200);
 }finally{await rm(dir,{recursive:true,force:true});}
});
