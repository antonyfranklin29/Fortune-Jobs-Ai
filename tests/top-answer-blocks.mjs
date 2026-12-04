import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {topAnswer,TOP_JOB_PAGES} from '../jobs/top-answers.mjs';
import {renderDemand,renderArea} from '../scripts/build-job-seo.mjs';
const date='2026-12-04';
const row=(i,extra={})=>({id:i,company:'Example',canonical_role:'accountant',job_title:'Junior Accountant',job_description:'0–2 years',salary:`$${20000+i*10000}/year`,...extra});
const options=rows=>({title:'Accountant',role:'accountant',place:'the United States',rows,date});
test('pay requires eight listings and uses interpolated midpoints; no mixed-unit estimate',()=>{
  assert.equal(topAnswer(options(Array.from({length:7},(_,i)=>row(i)))).pay,null);
  const facts=topAnswer(options(Array.from({length:8},(_,i)=>row(i))));
  assert.equal(facts.pay.low,37500);assert.equal(facts.pay.median,55000);assert.equal(facts.pay.high,72500);
  assert.equal(topAnswer(options([...Array.from({length:7},(_,i)=>row(i)),row(8,{salary:'$25/hour'})])).pay,null);
});
test('entry-level answer and pay exclude internships and senior titles',()=>{
  const facts=topAnswer({...options([row(1),row(2,{job_title:'Accountant Intern'}),row(3,{job_title:'Senior Accountant'})]),entry:true});
  assert.equal(facts.count,1);assert.equal(facts.pay,null);assert.match(facts.answer,/1 open entry-level/);
});
test('focused renderer uses the stricter answer without changing unrelated pages',()=>{
  const rows=Array.from({length:7},(_,i)=>row(i));
  const html=renderDemand({kind:'all-levels',path:'/jobs/accountant/',role:'accountant',title:'Accountant',h1:'Accountant jobs',answer:'old',rows,faq:[]},date);
  assert.match(html,/not enough listed pay to show a range/);assert.doesNotMatch(html,/JobPosting/);
  const other=renderDemand({kind:'all-levels',path:'/jobs/data-analyst/',role:'data-analyst',title:'Data Analyst',h1:'Data Analyst jobs',answer:'Keep this answer',rows:[],faq:[]},date);
  assert.match(other,/Keep this answer/);
  const state=renderArea({role:'business-analyst',title:'Business Analyst',state:'AL',stateName:'Alabama'},rows,new Set(),date);
  assert.match(state,/not enough listed pay to show a range/);
});
test('four saved pages have 40–80 word answers and identical visible/structured FAQs',async()=>{
  const un=s=>s.replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  for(const path of TOP_JOB_PAGES){
    const html=await readFile(new URL('..'+path+'index.html',import.meta.url),'utf8');
    const answer=un(html.match(/<p class="geo-answer">([^<]+)<\/p>/)[1]);
    assert(answer.split(/\s+/).length>=40 && answer.split(/\s+/).length<=80,path);
    assert.match(answer,/^Fortune Jobs AI lists [\d,]+ open/);
    const graph=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    const faq=graph.find(node=>node['@type']==='FAQPage');
    const visible=[...html.matchAll(/<h3>([^<]+)<\/h3><p>([^<]+)<\/p>/g)].map(([,q,a])=>({q:un(q),a:un(a)}));
    assert.equal(faq.mainEntity.length,5);
    assert.deepEqual(faq.mainEntity.map(x=>({q:x.name,a:x.acceptedAnswer.text})),visible);
    assert(!html.includes('JobPosting'));
  }
});
