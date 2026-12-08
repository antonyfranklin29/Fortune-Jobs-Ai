import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {WEEK_FOCUS_PAGES} from '../jobs/editorial.mjs';
import {inspect} from '../scripts/seo-audit.mjs';
const root=new URL('../',import.meta.url);
test('all eight generated pages are crawler-readable, truthful in scope and lead to a focused search',async()=>{
 for(const path of WEEK_FOCUS_PAGES){
  const html=await readFile(new URL(path.slice(1)+'index.html',root),'utf8');
  const result=inspect(html,'https://fortunejobsai.com'+path);
  for(const issue of ['canonical_not_self','faq_not_in_html','h1_count','little_crawler_content','invalid_json_ld','forbidden_jobposting'])assert(!result.issues.includes(issue),path+': '+issue);
  assert(!result.noindex,path);
  assert.match(html,/aria-label="Continue this job search"/);
  assert.match(html,/Search without an account or resume/);
  assert(!html.includes('JobPosting'));
  const schemas=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(([,body])=>JSON.parse(body));
  assert.deepEqual(schemas.map(schema=>schema['@type']),['BreadcrumbList','FAQPage']);
  for(const match of html.matchAll(/href="([^"#?]+)"/g)){
   const href=match[1];if(!href.startsWith('/')||href==='/'||href.includes('&amp;'))continue;
   await access(new URL(href.slice(1)+(href.endsWith('/')?'index.html':''),root));
  }
 }
});
