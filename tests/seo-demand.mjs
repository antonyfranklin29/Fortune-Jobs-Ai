import {test} from 'node:test';
import assert from 'node:assert/strict';
import {entryEvidence} from '../jobs/levels.mjs';
import {planRemote,isRemote,planEntry,planSalary,salaryStats} from '../jobs/demand.mjs';
import {renderDemand,discoveryChips,updateLlms} from '../scripts/build-job-seo.mjs';
import {shortPay,monthYear,snippet} from '../jobs/geo.mjs';
const date='2026-11-24',now=Date.parse(date+'T12:00:00Z'),roles=[{id:'software-engineer',name:'Software Engineer'}];
const row=(i,patch={})=>({id:i+1,job_title:'Software Engineer',company:'Example '+i,location:'Austin, TX',state_code:'TX',canonical_role:'software-engineer',country:'us',posted_at:date,apply_url:'https://whatjobs.test/'+i+'?sig=a%2fb+X',source:'whatjobs',is_remote:true,...patch});
test('remote matcher and exact hub/role thresholds use distinct open jobs',()=>{
 assert(isRemote({work_mode:'Remote - US only'}));assert(!isRemote({work_mode:'Hybrid'}));
 assert.equal(planRemote(Array.from({length:9},(_,i)=>row(i)),roles,now,date).length,0);
 const pages=planRemote(Array.from({length:25},(_,i)=>row(i)),roles,now,date);assert.equal(pages.length,2);
 const html=renderDemand(pages[1],date);assert(html.includes('Remote Software Engineer jobs'));assert(html.includes('limited to certain states'));assert(!html.includes('JobPosting'));
 assert(html.includes('https://whatjobs.test/24?sig=a%2fb+X'));
});
export {row,roles,date,now};

test('entry matcher honours explicit evidence and excludes senior associate and associate director',()=>{
 for(const title of ['Entry-level Data Analyst','Junior Engineer','Jr. Data Analyst','New Grad Software Engineer','Graduate Engineer','Associate Analyst','Early Career Developer','Apprentice Developer','Software Engineering Intern','Internship - Analyst'])assert(entryEvidence({job_title:title}).entry,title);
 for(const title of ['Senior Associate','Associate Director','Senior Software Engineer','Graduate Program Director','Principal Analyst','Staff Engineer'])assert(!entryEvidence({job_title:title,job_description:'0–2 years'}).entry,title);
 assert(entryEvidence({job_title:'Engineer',job_description:'Requires 0–2 years of experience.'}).years);
 assert(entryEvidence({job_title:'Engineer',job_description:'No experience required.'}).noExperience);
 assert(!entryEvidence({job_title:'Engineer',job_description:'Requires 5 years; no experience with Rust required.'}).entry);
});
test('entry pages require five non-internships, label internships separately and include role/state slices',()=>{
 const rows=Array.from({length:5},(_,i)=>row(i,{job_title:'Junior Software Engineer'}));
 const intern=row(90,{job_title:'Software Engineering Intern'}),regions=[{code:'TX',name:'Texas'}];
 assert.equal(planEntry([...rows.slice(0,4),intern],roles,regions,now,date).length,0);
 const pages=planEntry([...rows,intern],roles,regions,now,date);assert.equal(pages.length,3);assert(pages.every(page=>page.faq.length>=3 && page.faq.length<=5));assert.equal(pages[0].count,5);assert.equal(pages[0].internships,1);
 const html=renderDemand(pages[2],date);assert(html.includes('internship-label'));assert(html.includes('5 open entry-level and new-grad'));
 assert(pages.some(page=>page.path==='/jobs/entry-level/software-engineer/texas/'));
});


test('salary pages use eight same-unit listings and report medians without invented ranges',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i,{salary:'$'+(60000+i*10000)+'/year',company:i<2?'Repeated employer':'Employer '+i}));
 assert.equal(planSalary(rows.slice(0,7),roles,[{code:'TX',name:'Texas'}],now,date).length,0);
 const pages=planSalary(rows,roles,[{code:'TX',name:'Texas'}],now,date);assert.equal(pages.length,3);
 const stats=salaryStats(rows,'software-engineer');assert.equal(stats.median,95000);assert.equal(stats.low,77500);assert.equal(stats.high,112500);assert.equal(stats.employers.length,1);
 const html=renderDemand(pages[2],date);assert(html.includes('not a salary survey'));assert(html.includes('Highest listed employer medians'));assert(!html.includes('How does remote pay compare'));
 const narrow=planSalary(rows.map((job,i)=>({...job,job_title:'Software Engineer, Team '+i,salary:'$100,000/year'})),roles,[],now,date)[1];assert(narrow.answer.includes('about $100,000 a year'));assert(!narrow.answer.includes('$100,000–$100,000'));
 assert.equal(narrow.seoTitle.includes('~$100K/yr'),true);
});

test('salary and area search snippets lead with real pay and stay within limits',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i,{salary:'$'+(60000+i*10000)+'/year',company:'Employer '+i}));
 const page=planSalary(rows,roles,[{code:'TX',name:'Texas'}],now,date).find(model=>model.stateName==='Texas');
 assert.ok(page.seoTitle.length<=60,page.seoTitle);assert.match(page.seoTitle,/Salary in Texas: \$78K–\$113K\/yr/);
 assert.match(page.description,/\$77,500–\$112,500/);assert.ok(page.description.length<=155,page.description);
 const html=renderDemand(page,date);assert(html.includes('<title>'+page.seoTitle));assert(html.includes('content="'+page.description+'"'));
 assert.equal(shortPay({unit:'hour',low:22,high:28.5}),'$22–$28.50/hr');assert.equal(shortPay({unit:'year',low:100000,high:100400}),'~$100K/yr');
 assert.equal(monthYear('2026-11-30'),'Nov 2026');
 assert.equal(snippet(['a'.repeat(100),'b'.repeat(60),'c.'],155),'a'.repeat(100)+' c.');
});

test('role chips and llms links only point at generated targets',()=>{
 const paths=new Set(['/jobs/remote/software-engineer/','/jobs/entry-level/software-engineer/','/salaries/software-engineer/texas/','/jobs/remote/','/jobs/entry-level/','/salaries/']);
 const html=discoveryChips({role:'software-engineer',stateName:'Texas'},paths);assert(html.includes('Remote'));assert(html.includes('Salary'));assert(!html.includes('H-1B filers'));
 const text=updateLlms('# Site\n## Main pages\n- Home\n\n## Other\nText',paths);assert(text.includes('/jobs/remote/'));assert(!text.includes('https://fortunejobsai.com/h1b/'));assert.equal(updateLlms(text,paths),text);
});
test('new page schemas mirror visible FAQs and include BreadcrumbList and visible FAQPage only',()=>{
 const page=planRemote(Array.from({length:25},(_,i)=>row(i)),roles,now,date)[0],html=renderDemand(page,date);
 const schemas=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(match=>JSON.parse(match[1]));assert.deepEqual(schemas.map(s=>s['@type']),['BreadcrumbList','FAQPage']);
 const decode=s=>s.replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#39;',"'");
 const visible=[...html.match(/<section class="faq"[\s\S]*?<\/section>/)[0].matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)].map(([,q,a])=>({q:decode(q),a:decode(a)}));
 assert.deepEqual(schemas[1].mainEntity.map(item=>({q:item.name,a:item.acceptedAnswer.text})),visible);
});


test('entry FAQs label their role/count/pay scope and require eight same-unit pay samples',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i,{job_title:'Junior Software Engineer',salary:'$'+(60000+i*10000)+'/year'}));
 for(const count of [5,7,8]){
  const pages=planEntry(rows.slice(0,count),roles,[{code:'TX',name:'Texas'}],now,date);
  for(const page of pages){
   const countFaq=page.faq.find(item=>item.q.startsWith('How many'));
   assert.match(countFaq.q,/entry-level and new-grad/);assert.match(countFaq.a,/entry-level and new-grad/);
   const pay=page.faq.find(item=>item.q.startsWith('How much'));
   assert.match(pay.q,/entry-level and new-grad/);
   if(count<8){assert.match(pay.a,/not enough listed pay/);assert(!pay.a.includes('$'));}
   else{assert.match(pay.a,/based on 8 listings/);assert.match(pay.a,/25th–75th percentile/);}
   const html=renderDemand(page,date);
   const schema=JSON.parse([...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].find(([,body])=>JSON.parse(body)['@type']==='FAQPage')[1]);
   assert.deepEqual(schema.mainEntity.map(item=>({q:item.name,a:item.acceptedAnswer.text})),page.faq);
   assert(page.faq.length>=3 && page.faq.length<=5);
  }
 }
});

test('entry pay never combines units or counts internships to reach its minimum',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i,{job_title:'Junior Software Engineer',salary:i<4?'$80,000/year':'$40/hour'}));
 const intern=row(90,{job_title:'Software Engineering Intern',salary:'$80,000/year'});
 for(const page of planEntry([...rows,intern],roles,[],now,date)){
  assert.match(page.faq.find(item=>item.q.startsWith('How much')).a,/not enough listed pay/);
 }
});

test('entry experience FAQ agrees with singular and plural evidence counts',()=>{
 const rows=Array.from({length:5},(_,i)=>row(i,{job_title:'Junior Software Engineer',job_description:i===0?'0–2 years of experience.':i===1?'No experience required.':''}));
 const page=planEntry(rows,roles,[],now,date).find(item=>item.role);
 assert.match(page.faq.find(item=>item.q==='Do I need experience?').a,/1 listing mentions 0–2 years and 1 listing says no experience required/);
});

test('Colorado Data Scientist salary URL survives sparse pay without inventing a range',()=>{
 const role={id:'data-scientist',name:'Data Scientist'},co={code:'CO',name:'Colorado'};
 const path='/salaries/data-scientist/colorado/';
 const job=(i,patch={})=>row(i,{job_title:role.name,canonical_role:role.id,state_code:'CO',location:'Aurora, CO',salary:'$100,000/year',...patch});
 const plan=items=>planSalary(items,[role],[co,{code:'TX',name:'Texas'}],now,date);
 const local=Array.from({length:7},(_,i)=>job(i));
 const pages=plan([...local,job(7,{salary:'$50/hour'}),job(8,{state_code:'TX'}),job(9,{closed_at:date}),job(10,{expires_at:date}),local[0]]);
 const guide=pages.find(m=>m.path===path);
 assert.equal(guide.rows.length,8);
 assert(!pages.some(m=>m.state==='TX'));
 const paths=new Set(pages.map(m=>m.path));
 const html=renderDemand(guide,date,paths);
 assert.match(html,/Usable annual pay: 7. Usable hourly pay: 1/);
 assert(html.includes('rel="canonical" href="https://fortunejobsai.com'+path+'"'));
 assert(html.includes('q=Data+Scientist&amp;location=Colorado'));
 assert(html.includes('href="/salaries/data-scientist/"'));
 assert(!/\$|Listed pay summary|JobPosting|FAQPage/.test(html));
 const national=pages.find(m=>m.role && !m.state);
 assert(renderDemand({...national,children:[guide]},date,paths).includes('href="'+path+'"'));
 assert.deepEqual(plan([]),[]);
 const empty=plan(Array.from({length:8},(_,i)=>job(i,{state_code:'TX'}))).find(m=>m.path===path);
 assert.equal(empty.rows.length,0);
 assert(!renderDemand(empty,date).includes('href="/salaries/data-scientist/"'));
 const recovered=plan([...local,job(11)]).filter(m=>m.path===path);
 assert.equal(recovered.length,1);
 assert.equal(recovered[0].stats.count,8);
 assert(renderDemand(recovered[0],date).includes('Listed pay summary'));
});

test('Virginia physical therapist pay excludes weekly-rate titles even when the salary field is annual',()=>{
 const role={id:'physical-therapist',name:'Physical Therapist'};
 const region={code:'VA',name:'Virginia'};
 const path='/salaries/physical-therapist/virginia/';
 const job=(i,patch={})=>row(i,{canonical_role:role.id,state_code:region.code,location:'Richmond, VA',
  job_title:role.name,salary:'$96,000/year',...patch});
 const weekly=Array.from({length:9},(_,i)=>job(i,{job_title:'Travel Physical Therapist - $2,000 per week',salary:'$104,000/year'}));
 const plan=rows=>planSalary(rows,[role],[region],now,date).find(model=>model.path===path);
 const limited=plan(weekly);
 assert.equal(limited.stats,null);
 const paths=new Set(['/jobs/physical-therapist/virginia/']);
 const html=renderDemand(limited,date,paths);
 assert.match(html,/<title>Physical Therapist Salary in Virginia \| Listed Pay<\/title>/);
 assert.match(html,/What Virginia physical therapist jobs list for pay/);
 assert.match(html,/insufficient comparable pay/);
 assert.match(html,/href="\/jobs\/physical-therapist\/virginia\/">Browse Virginia Physical Therapist openings/);
 assert.doesNotMatch(html,/\$|JobPosting/);
 const comparable=Array.from({length:8},(_,i)=>job(i+20));
 const verified=plan([...weekly,...comparable]);
 assert.equal(verified.stats.count,8);
 assert.equal(verified.stats.median,96000);
 const verifiedHtml=renderDemand(verified,date,paths);
 const faq=Array.from(verifiedHtml.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),m=>JSON.parse(m[1])).find(x=>x['@type']==='FAQPage');
 assert.deepEqual(faq.mainEntity.map(q=>({q:q.name,a:q.acceptedAnswer.text})),verified.faq);
 for(const {q,a} of verified.faq) assert(verifiedHtml.includes('<h3>'+q+'</h3><p>'+a+'</p>'));
});

test('West Virginia and Connecticut annual comparisons exclude weekly pay and deduplicate agency inputs',()=>{
 const role={id:'physical-therapist',name:'Physical Therapist'};
 const regions=[{code:'WV',name:'West Virginia'},{code:'CT',name:'Connecticut'}];
 for(const region of regions){
  const location=region.code==='WV'?'Fayetteville, WV':'Meriden, CT';
  const job=(i,patch={})=>row(i,{canonical_role:role.id,state_code:region.code,location,
   job_title:'Physical Therapist - '+i,salary:'$96,000/year',...patch});
  const annual=Array.from({length:7},(_,i)=>job(i));
  const agencyCopy=job(20,{job_title:' Physical Therapist  - 0 ',company:'Different agency'});
  const weekly=job(30,{job_title:'Travel PT - $2,904 per week',salary:'$139,392'});
  const slashRate=job(31,{job_title:'Travel PT - $2,500/wk',salary:'$120,000'});
  const path='/salaries/physical-therapist/'+region.name.toLowerCase().replace(' ','-')+'/';
  const models=jobs=>planSalary(jobs,[role],regions,now,date);
  const limited=models([...annual,weekly,slashRate,agencyCopy]).find(page=>page.path===path);
  assert.equal(limited.stats,null);
  const html=renderDemand(limited,date);
  assert.match(html,/insufficient comparable pay/);
  assert.match(html,/matching titles, locations, and pay contribute one observation/);
  assert.match(html,/Search Physical Therapist jobs in /);
  assert.doesNotMatch(html,/\$|JobPosting/);
  const structured=Array.from(html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),m=>JSON.parse(m[1])).find(x=>x['@type']==='FAQPage');
  assert.deepEqual(structured.mainEntity.map(q=>({q:q.name,a:q.acceptedAnswer.text})),limited.faq);
  for(const {q,a} of limited.faq) assert(html.includes('<h3>'+q+'</h3><p>'+a+'</p>'));
  // Identical titles and pay in a different location are a separate observation.
  const otherLocation=job(40,{job_title:annual[0].job_title,location:'Other city, '+region.code});
  const verified=models([...annual,weekly,slashRate,agencyCopy,otherLocation]).find(page=>page.path===path);
  assert.equal(verified.stats.count,8);
  assert.equal(verified.stats.median,96000);
  assert.deepEqual(verified.stats.employers,[]);
 }
});

test('other state and national salary pages separate travel, other weekly, and annual observations',()=>{
 const role={id:'physical-therapist',name:'Physical Therapist'},region={code:'TX',name:'Texas'};
 const job=(i,patch={})=>row(i,{canonical_role:role.id,job_title:'Physical Therapist '+i,location:'Austin, TX',salary:'$96,000/year',...patch});
 const annual=Array.from({length:8},(_,i)=>job(i));
 annual[0].company='First Staffing';
 const copy=job(20,{job_title:annual[0].job_title,company:'Second Staffing'});
 const distinctEmployers=[job(21,{job_title:'Physical Therapist',company:'Hospital One'}),
  job(22,{job_title:'Physical Therapist',company:'Hospital Two'})];
 const travel=Array.from({length:8},(_,i)=>job(30+i,{job_title:'Travel PT - $2,000–$2,400 per week in city '+i,salary:'$96,000–$115,200'}));
 const travelCopy=job(40,{job_title:travel[0].job_title,salary:travel[0].salary});
 const otherWeekly=Array.from({length:8},(_,i)=>job(45+i,{job_title:'Physical Therapist $1,000/wk shift '+i,salary:'$48,000'}));
 const descOnly=job(60,{job_description:'Compensation is $2,200 per week. Other assignments pay $2,400 per week.',salary:'$105,600'});
 const noisy=job(61,{job_title:'Travel PT - $2,100 per week or $2,400 per week',salary:'$104,000'});
 const pages=planSalary([...annual,copy,...distinctEmployers,...travel,travelCopy,...otherWeekly,descOnly,noisy],[role],[region],now,date);
 for(const model of pages.filter(p=>p.role===role.id)){
  assert.equal(model.stats.count,10);
  assert.equal(model.stats.median,96000);
  assert.deepEqual(model.weeklyPay,[{kind:'travel',count:8,low:2200,median:2200,high:2200},{kind:'other',count:8,low:1000,median:1000,high:1000}]);
  const html=renderDemand(model,date);
  assert.match(html,/Listed weekly travel pay/);
  assert.match(html,/Other listed weekly pay/);
  assert.match(html,/8 comparable observations with an explicit weekly rate/);
  assert.match(html,/\$2,200 per week/);
  assert.doesNotMatch(html,/JobPosting/);
 }
 const statePath='/salaries/physical-therapist/texas/';
 const few=travel.slice(0,4);
 assert(!planSalary(few,[role],[region],now,date).some(p=>p.path===statePath));
 const retained=planSalary(few,[role],[region],now,date,new Set([statePath])).find(p=>p.path===statePath);
 assert.equal(retained.stats,null);
 assert.deepEqual(retained.weeklyPay,[]);
 assert.match(renderDemand(retained,date),/insufficient comparable pay/);
 assert.match(renderDemand(retained,date),/location=Texas/);
});

test('salary hub explains evidence and pay periods in visible, matching FAQ answers',()=>{
 const rows=Array.from({length:8},(_,i)=>row(i,{salary:'$'+(60000+i*10000)+'/year'}));
 const [hub,national]=planSalary(rows,roles,[],now,date);
 const html=renderDemand(hub,date);
 assert.equal(hub.path,'/salaries/');
 assert.match(html,/<title>U\.S\. Job Salaries by Role and State/);
 assert.match(html,/<link rel="canonical" href="https:\/\/fortunejobsai\.com\/salaries\/"/);
 assert.match(hub.answer,/at least eight comparable pay observations in the same pay period/);
 assert.match(hub.faq[1].a,/weekly travel rate does not contribute to an annual or hourly range/);
 for(const {a} of hub.faq) assert(a.split(/\s+/).length>=40 && a.split(/\s+/).length<=60);
 const schema=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(([,body])=>JSON.parse(body)).find(item=>item['@type']==='FAQPage');
 assert.deepEqual(schema.mainEntity.map(item=>({q:item.name,a:item.acceptedAnswer.text})),hub.faq);
 for(const {q,a} of hub.faq) assert(html.includes('<h3>'+q+'</h3><p>'+a+'</p>'));
 assert(!renderDemand(national,date).includes(hub.faq[0].q));
 assert(!html.includes('JobPosting'));
});

test('Pennsylvania Data Analyst salary snippet uses its own comparable sample',()=>{
 const role={id:'data-analyst',name:'Data Analyst'};
 const rows=Array.from({length:8},(_,i)=>row(i,{job_title:role.name,canonical_role:role.id,state_code:'PA',location:'Pittsburgh, PA',salary:'$80,000/year'}));
 const pages=planSalary(rows,[role],[{code:'PA',name:'Pennsylvania'}],now,date);
 const state=pages.find(model=>model.state==='PA');
 assert.match(state.description,/from 8 Pennsylvania Data Analyst pay observations/);
 assert.match(state.description,/\$80,000 a year/);
 assert.doesNotMatch(pages.find(model=>model.role===role.id && !model.state).description,/Pennsylvania/);
 const html=renderDemand(state,date);
 assert.match(html,/q=Data\+Analyst&amp;location=Pennsylvania">Search Data Analyst jobs in Pennsylvania/);
 assert.match(html,/recent openings without listed pay/);
});
