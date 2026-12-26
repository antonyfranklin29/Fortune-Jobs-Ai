import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspect} from '../scripts/seo-audit.mjs';
import {freshness,staticSeoContent} from '../scripts/seo-freshness.mjs';
const html='<html><head><title>Job portal</title><meta name="description" content="Search jobs"><link rel="canonical" href="https://fortunejobsai.com/"><link rel="stylesheet" href="/asset-old.css"><script src="/asset-old.js"></script><style>body{color:red}</style></head><body><main><h1>Find jobs</h1><p>Browse current roles.</p><details><summary>Is search free?</summary><p>Search has a free option.</p></details></main></body></html>';
test('homepage date survives clock-only and unrelated asset builds',()=>{
 const first=freshness(null,staticSeoContent(html),'2026-12-04');
 const rebuilt=html.replaceAll('asset-old','asset-new').replace('color:red','color:blue');
 assert.deepEqual(freshness(first,staticSeoContent(rebuilt),'2026-12-09'),first);
});
test('visible copy, FAQ, search links and SEO metadata changes advance homepage date',()=>{
 const first=freshness(null,staticSeoContent(html),'2026-12-04');
 for(const changed of [html.replace('Find jobs','Find relevant jobs'),html.replace('Search has a free option.','Search before creating an account.'),html.replace('Search jobs','Search current jobs'),html.replace('https://fortunejobsai.com/','https://fortunejobsai.com/new/'),html.replace('</main>','<a href="/jobs/">Browse roles</a></main>')]){
  const next=freshness(first,staticSeoContent(changed),'2026-12-09');
  assert.equal(next.lastmod,'2026-12-09');assert.notEqual(next.digest,first.digest);
 }
});

test('homepage metadata serves the same job-search description in source and published HTML',async()=>{
 const source=await readFile(new URL('../react/index.html',import.meta.url),'utf8');
 const published=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const expected=inspect(source,'https://fortunejobsai.com/').description;
 assert.match(expected,/Search U\.S\. jobs by title, city or state/);
 assert.match(expected,/free ATS resume score/);
 for(const html of [source,published]){
  const page=inspect(html,'https://fortunejobsai.com/');
  assert.equal(page.description,expected);
  assert(!page.issues.includes('description_length'));
  assert(html.includes('<meta property="og:description" content="'+expected+'">'));
 }
});

test('homepage crawler content links directly to current sitemap hubs',async()=>{
 const source=await readFile(new URL('../react/index.html',import.meta.url),'utf8');
 const published=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const sitemap=await readFile(new URL('../sitemap.xml',import.meta.url),'utf8');
 const links=html=>[...html.match(/<section aria-label="Browse jobs and salaries">[\s\S]*?<\/section>/)[0].matchAll(/href="([^"]+)"/g)].map(([,href])=>href);
 assert.deepEqual(links(published),links(source));
 assert(links(published).length>=10);
 for(const path of links(published))assert(sitemap.includes('<loc>https://fortunejobsai.com'+path+'</loc>'));
});

test('AI Studio is indexed in the sitemap with visible static headings and inbound links',async()=>{
 const html=await readFile(new URL('../ai-studio.html',import.meta.url),'utf8');
 const sitemap=await readFile(new URL('../sitemap.xml',import.meta.url),'utf8');
 assert.equal([...html.matchAll(/<h1>/g)].length,1);
 for(const title of ['Resume tools','Tools for any job','Plan your next role']) assert(html.includes('<h2>'+title+'</h2>'));
 assert(sitemap.includes('<loc>https://fortunejobsai.com/ai-studio.html</loc>'));
 for(const file of ['index.html','resume-search.html']){
  const inbound=await readFile(new URL('../'+file,import.meta.url),'utf8');
  assert.match(inbound,/<a href="\/ai-studio.html">/);
 }
});

test('find-jobs and resume-builder publish substantive static introductions and useful links',async()=>{
 for(const file of ['find-jobs.html','resume-builder.html']){
  const html=await readFile(new URL('../'+file,import.meta.url),'utf8');
  const page=inspect(html,'https://fortunejobsai.com/'+file);
  assert.equal(page.h1.length,1);
  assert(page.words>=80, file+' has '+page.words+' words');
  for(const target of ['/jobs/','/resume-search.html','/ai-studio.html']) assert(page.links.includes(target),file+' → '+target);
 }
});

test('homepage preloads the same mobile artwork as its first visible banner',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const mobile=html.match(/<link rel="preload" as="image" media="\(max-width: 700px\)" href="([^"]+)" fetchpriority="high">/)?.[1];
 assert(mobile);
 assert(html.includes('<source media="(max-width: 700px)" srcset="'+mobile+'">'));
 assert.match(html,/<link rel="preload" as="font"[^>]+crossorigin[^>]*>/);
 await readFile(new URL('../'+mobile.replace(/^\.\//,''),import.meta.url));
});
