import {test} from 'node:test';import assert from 'node:assert/strict';
import {editorialSection,editorialLinks,PRIORITY_PAGES,WEEK_FOCUS_PAGES} from '../jobs/editorial.mjs';
import {renderArea,renderDemand} from '../scripts/build-job-seo.mjs';
import {readFileSync,existsSync} from 'node:fs';
import {AREA_FAQ_OVERRIDES,areaFaqWithEditorial} from '../jobs/editorial.mjs';
import {planEntry} from '../jobs/demand.mjs';

const approvals=[
 {path:'/jobs/software-engineer/denver-co/',file:'denver',place:'Denver, CO',target:{city:'Denver',state:'CO',stateName:'Colorado'}},
 {path:'/jobs/software-engineer/texas/',file:'texas',place:'Texas',target:{state:'TX',stateName:'Texas'}},
 {path:'/jobs/entry-level/data-analyst/',file:'entry-level-data-analyst',place:'the United States',model:true,target:{state:'TX'}},
 {path:'/jobs/data-analyst/phoenix-az/',file:'phoenix-data-analyst',place:'Phoenix, AZ',title:'Data Analyst',role:'data-analyst',auto:3,noPay:true,target:{city:'Phoenix',state:'AZ',stateName:'Arizona'}},
 {path:'/jobs/data-analyst/maryland/',file:'maryland-data-analyst',place:'Maryland',title:'Data Analyst',role:'data-analyst',target:{state:'MD',stateName:'Maryland'}},
 {path:'/jobs/registered-nurse/california/',file:'rn-california',place:'California',title:'Registered Nurse',role:'registered-nurse',auto:5,exportAuto:4,autoQs:['How many Registered Nurse jobs are open in California?','How much do Registered Nurse jobs in California pay?','Which employers are hiring for Registered Nurse jobs in California?','Do I need a license?','Are there entry-level Registered Nurse jobs in California?'],target:{state:'CA',stateName:'California'}},
].map(page=>({...page,faq:[...readFileSync(new URL('../docs/ops/'+page.file+'-faq-approved-2026-12-19.md',import.meta.url),'utf8').matchAll(/^Q: (.+)\r?\nA: (.+)$/gm)].map(([,q,a])=>({q:q.replace(/\r$/,''),a:a.replace(/\r$/,'')}))}));
const decode=html=>html.replace(/&(?:amp|lt|gt|quot|#39);/g,s=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[s]));
function pageFaq(html){
 const visible=[...((html.match(/<section class="faq"[^>]*>(.*?)<\/section>/s)||[])[1]||'').matchAll(/<h3(?: id="recent-entry-level-jobs")?>(.*?)<\/h3><p>(.*?)<\/p>/gs)].map(([,q,a])=>({q:decode(q),a:decode(a)}));
 const schema=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(([,json])=>JSON.parse(json)).find(item=>item['@type']==='FAQPage');
 assert.deepEqual(visible,schema?.mainEntity.map(item=>({q:item.name,a:item.acceptedAnswer.text}))||[]);
 return visible;
}

for(const page of approvals){
 test(page.file+' appends the exact approved FAQ after its existing automatic questions',()=>{
  assert.equal(page.faq.length,5);assert.deepEqual(AREA_FAQ_OVERRIDES[page.path],page.faq);
  const rows=Array.from({length:50},(_,i)=>({id:i+1,job_title:'Junior '+(page.model?'Data Analyst':page.title||'Software Engineer'),company:'Example '+i,location:page.place,state_code:page.target.state,canonical_role:page.model?'data-analyst':page.role||'software-engineer',country:'us',salary:page.noPay?null:'$100,000/year',posted_at:'2026-12-19',closed_at:null,apply_url:'https://example.test/jobs/'+i}));
  const roleTitle=page.title||'Software Engineer';
  const target={role:page.role||'software-engineer',title:roleTitle,...page.target};
  const now=Date.parse('2026-12-19T20:00:00Z');
  const model=page.model?planEntry(rows,[{id:'data-analyst',name:'Data Analyst'}],[],now,'2026-12-19').find(model=>model.path===page.path):null;
  const html=page.model?renderDemand(model,'2026-12-19'):renderArea(target,rows,new Set(),'2026-12-19',[],now,new Set());
  const actual=pageFaq(html);
  assert.equal(actual.length,(page.auto||4)+5);assert.deepEqual(actual.slice(page.auto||4),page.faq);
  if(page.model)assert.deepEqual(actual.slice(0,4),model.faq);
  else assert.deepEqual(actual.slice(0,page.auto||4).map(item=>item.q),page.autoQs||[
   `How many ${roleTitle} jobs are open in ${page.place}?`,
   ...(page.noPay?[]:[`How much do ${roleTitle} jobs in ${page.place} pay?`]),
   `Which employers are hiring for ${roleTitle} jobs in ${page.place}?`,
   `Are there entry-level ${roleTitle} jobs in ${page.place}?`,
  ]);
  assert.equal(new Set(actual.map(item=>item.q)).size,actual.length);assert(!html.includes('JobPosting'));
  assert.deepEqual(areaFaqWithEditorial(page.path,actual),actual);
 });
 test('exported '+page.file+' preserves approved text and visible/schema parity',()=>{
  const html=readFileSync(new URL('..'+page.path+'index.html',import.meta.url),'utf8');
  const auto=page.exportAuto||page.auto||4;const faq=pageFaq(html);assert.equal(faq.length,auto+5);assert.deepEqual(faq.slice(auto),page.faq);
 });
}
test('only the exact approved routes receive editorial FAQ questions',()=>{
 const allowed=new Set(approvals.map(page=>page.path));assert.deepEqual(Object.keys(AREA_FAQ_OVERRIDES),[...allowed]);
 const automatic=[{q:'Existing automatic question',a:'Unchanged answer'}];
 const sitemap=readFileSync(new URL('../sitemap.xml',import.meta.url),'utf8');
 const paths=[...[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([,url])=>new URL(url).pathname),...approvals.map(page=>page.path+'extra/')];
 for(const path of paths){
  if(allowed.has(path))continue;
  assert.equal(areaFaqWithEditorial(path,automatic),automatic,path);
  const file=new URL('..'+path+(path.endsWith('/')?'index.html':''),import.meta.url);
  if(existsSync(file)){
   const text=decode(readFileSync(file,'utf8'));
   for(const page of approvals)for(const item of page.faq)assert(!text.includes(item.q),path);
  }
 }
 for(const target of [{role:'software-engineer',title:'Software Engineer',city:'Austin',state:'TX',stateName:'Texas'},{role:'software-engineer',title:'Software Engineer',city:'Aurora',state:'CO',stateName:'Colorado'},{role:'data-analyst',title:'Data Analyst',state:'TX',stateName:'Texas'},{role:'data-analyst',title:'Data Analyst',city:'Mesa',state:'AZ',stateName:'Arizona'}]){
  const faq=pageFaq(renderArea(target,[],new Set(),'2026-12-19',[],Date.parse('2026-12-19T20:00:00Z'),new Set()));
  for(const page of approvals)for(const item of page.faq)assert(!faq.some(entry=>entry.q===item.q));
 }
 for(const path of ['/jobs/entry-level/business-analyst/','/jobs/entry-level/cybersecurity-analyst/','/jobs/entry-level/data-analyst/texas/','/jobs/remote/data-analyst/']){
  const model={path,kind:path.includes('/remote/')?'remote':'entry-level',role:'data-analyst',title:'Data Analyst',h1:'Other search',answer:'Existing answer',rows:[],faq:automatic};
  const actual=pageFaq(renderDemand(model,'2026-12-19'));
  assert.deepEqual(actual,automatic,path);
 }

});

test('existing editorial pages retain observed facts without padding unrelated pages',()=>{
 assert.equal(PRIORITY_PAGES.size,21);assert.equal(WEEK_FOCUS_PAGES.size,8);
 const rows=[{company:'Real A',job_title:'Data Analyst SQL',state_code:'NC'},{company:'Real B',job_title:'Data Analyst SQL',state_code:'NC'},{company:'Jobg8',job_title:'Python',state_code:'TX'}];
 const html=editorialSection('/jobs/data-analyst/raleigh-nc/',rows,'data-analyst',new Set());
 assert(html.includes('2 listings from 2'));assert(html.includes('SQL (2)'));assert(!html.includes('Python'));assert(!html.includes('Jobg8'));
 assert.equal(editorialSection('/jobs/unselected/',rows,'data-analyst',new Set()),'');
});

test('all eight December priority pages have distinct useful guidance and no invented figures',()=>{
 const expected=[
  ['/salaries/machine-learning-engineer/','machine-learning-engineer','Compare ML pay with the actual role'],
  ['/jobs/entry-level/machine-learning-engineer/','machine-learning-engineer','Check what an entry-level ML role involves'],
  ['/jobs/registered-nurse/pennsylvania/','registered-nurse','Check the nursing role before applying'],
  ['/jobs/entry-level/software-engineer/','software-engineer','Compare junior engineering responsibilities'],
  ['/salaries/data-analyst/','data-analyst','Compare analyst pay within its scope'],
  ['/jobs/entry-level/data-analyst/','data-analyst','Show how you turn data into decisions'],
  ['/jobs/entry-level/software-engineer/virginia/','software-engineer','Check the Virginia worksite and requirements'],
  ['/jobs/entry-level/business-analyst/virginia/','business-analyst','Check the analyst work behind the title'],
 ];
 assert.deepEqual([...WEEK_FOCUS_PAGES],expected.map(([path])=>path));
 const texts=new Set();
 for(const [path,role,heading] of expected){
  const html=editorialSection(path,[{company:'Real Company',job_title:'Example',state_code:'VA'}],role,new Set());
  assert(html.includes(heading));assert(html.includes('1 listing from 1 distinct advertised company name'));
  assert.doesNotMatch(html,/\$|guaranteed|straight from employers|skip the middleman|JobPosting/);
  assert(!html.includes('<a '));texts.add(html);
 }
 assert.equal(texts.size,8);
});

test('focused links keep their role, level and geography, and require existing eligible pages',()=>{
 const paths=new Set(['/jobs/entry-level/software-engineer/','/jobs/software-engineer/virginia/','/jobs/entry-level/business-analyst/virginia/','/jobs/registered-nurse/new-jersey/']);
 const entry=editorialLinks('/jobs/entry-level/software-engineer/virginia/','software-engineer',paths);
 assert.deepEqual(entry.map(([path])=>path),[...paths].slice(0,3));
 const nurse=editorialLinks('/jobs/registered-nurse/pennsylvania/','registered-nurse',paths);
 assert.deepEqual(nurse,[['/jobs/registered-nurse/new-jersey/','Explore Registered Nurse jobs in New Jersey']]);
 for(const [path] of [...entry,...nurse])assert(paths.has(path));
});

test('focus evidence excludes blank and disguised provider company names and escapes listing text',()=>{
 const html=editorialSection('/jobs/entry-level/data-analyst/',[
  {company:'  ',job_title:'SQL'}, {company:' Jobg8 Feed',job_title:'SQL'},
  {company:'Real <Company>',job_title:'Data Analyst SQL'},
  {company:'Real <Company>',job_title:'Data Analyst SQL'},
 ],'data-analyst',new Set());
 assert(html.includes('2 listings from 1 distinct advertised company name'));
 assert(html.includes('SQL (2)'));assert(!html.includes('SQL (4)'));assert(!html.includes('Jobg8'));
});
test('related/nearby links require a real eligible destination and do not invent a city page',()=>{
 const existing=new Set(['/jobs/business-analyst/raleigh-nc/','/jobs/data-analyst/charlotte-nc/']);
 const links=editorialLinks('/jobs/data-analyst/raleigh-nc/','data-analyst',existing);
 assert.equal(links.length,2);for(const [path] of links)assert(existing.has(path));assert(!links.some(([p])=>p.includes('data-scientist')));
});
test('demand breadcrumb schema matches the visible trail and never emits JobPosting',()=>{
 const html=renderDemand({path:'/salaries/',h1:'Listed salaries',answer:'Listed pay from current jobs.',rows:[],kind:'salary',faq:[]},'2026-11-24');
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);assert.equal(schema['@type'],'BreadcrumbList');
 assert.deepEqual(schema.itemListElement.map(i=>i.position),[1,2,3]);for(const item of schema.itemListElement)assert(html.includes(item.name));assert(!html.includes('JobPosting'));
});

test('national entry Data Analyst separates internships and groups proven requisition reposts',()=>{
 const date='2026-12-19',now=Date.parse(date+'T20:00:00Z');
 const job=(id,fields={})=>({id,job_title:'Junior Data Analyst',company:'Example Employer',state_code:'IL',
  canonical_role:'data-analyst',country:'us',location:'Chicago, IL',posted_at:date,closed_at:null,
  apply_url:'https://example.test/jobs/'+id,...fields});
 const description='Full time JR15000 '+ 'Create data visualizations and communicate findings using current data. '.repeat(3);
 const internship={job_title:'Data Visualization Analyst Spring Intern',job_description:description};
 const rows=[job(1,internship),job(2,{...internship,location:'Springfield, IL',posted_at:'2026-12-18'}),
  job(3,{...internship,job_description:description.replace('JR15000','JR15001')}),
  job(4,{...internship,company:'Another Employer'}),
  job(5,{...internship,job_description:description.replace('JR15000','')}),
  job(6,{...internship,job_description:description.replace('JR15000','')}),
  ...Array.from({length:5},(_,i)=>job(10+i))];
 const role={id:'data-analyst',name:'Data Analyst'};
 const pages=planEntry(rows,[role],[{code:'IL',name:'Illinois'}],now,date);
 const national=pages.find(page=>page.path==='/jobs/entry-level/data-analyst/');
 const illinois=pages.find(page=>page.path==='/jobs/entry-level/data-analyst/illinois/');
 assert.deepEqual(national.rows.filter(row=>row.id<10).map(row=>row.id),[6,5,4,3,1]);
 assert.equal(national.internships,5);
 assert.equal(national.count,5);
 assert.equal(illinois.internships,6);
 const html=renderDemand(national,date,new Set([illinois.path]));
 assert.match(html,/<title>Entry-Level Data Analyst Jobs for New Grads \| Fortune Jobs AI<\/title>/);
 assert.match(html,/<h1>Entry-Level Data Analyst Jobs for New Grads<\/h1>/);
 assert.match(html,/<h2>Entry-level and new-grad openings<\/h2>[\s\S]*<h3>Junior Data Analyst<\/h3>[\s\S]*<h2>Data Analyst internships<\/h2>[\s\S]*<h3>Data Visualization Analyst Spring Intern<\/h3>/);
 assert.match(html,/href="#recent-entry-level-jobs"[\s\S]*id="recent-entry-level-jobs"/);
 assert.doesNotMatch(html,/example.test\/jobs\/2"/);
 assert.deepEqual(pageFaq(html).slice(4),approvals.find(page=>page.path===national.path).faq);
 assert.doesNotMatch(renderDemand(illinois,date),/id="recent-entry-level-jobs"|<h2>Data Analyst internships<\/h2>/);
});
