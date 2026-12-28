import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {areaFacts,answerBlock,areaFaq,faqSchema,parsedPay,percentile,hubAnswer,hubFaq,licenseAnswer} from '../jobs/geo.mjs';
import {renderArea,renderHub,planHubs,planPages,hubDirectory,addSitemapUrls} from '../scripts/build-job-seo.mjs';
import {areaListings,newestFirst,openListing,sanJoseMlListingGroups} from '../jobs/catalogue.mjs';
const date='2026-11-23',now=Date.parse(date+'T15:00:00Z');
const {roles}=JSON.parse(readFileSync('config/job-roles.json','utf8'));
const {regions}=JSON.parse(readFileSync('config/us-regions.json','utf8'));
const target={role:'registered-nurse',title:'Registered Nurse',state:'AZ',stateName:'Arizona'};
const row=(i,patch={})=>({id:i+1,job_title:'Registered Nurse',canonical_role:'registered-nurse',company:i%2?'Care & Health':'A <Hospital>',location:'Phoenix, AZ',state_code:'AZ',country:'us',closed_at:null,posted_at:date,apply_url:'https://fixture.test/'+i,source:'whatjobs',...patch});
const unescape=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const textBlock=html=>unescape(html.match(/<p class="geo-answer">(.*?)<\/p>/s)[1]);
const schemas=html=>[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(match=>JSON.parse(match[1]));
const visibleFaq=html=>[...html.match(/<section class="faq"[\s\S]*?<\/section>/)[0].matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/gs)].map(([,q,a])=>({q:unescape(q),a:unescape(a)}));
const wordCount=text=>text.trim().split(/\s+/).length;

test('salary parsing keeps units separate, ignores foreign/unknown pay and computes linear quartiles',()=>{
 assert.deepEqual(parsedPay('$38–$52/hr'),{unit:'hour',midpoint:45});
 assert.deepEqual(parsedPay('USD 80k - 100k per year'),{unit:'year',midpoint:90000});
 assert.deepEqual(parsedPay('$80-100k / year'),{unit:'year',midpoint:90000});
 assert.deepEqual(parsedPay('$80,000 base + $20,000 bonus'),{unit:'year',midpoint:80000});
 for(const salary of ['CAD $90,000','€80,000','$4,000 per month','not listed','45/hr'])assert.equal(parsedPay(salary),null);
 assert.equal(percentile([50,10,40,20,30],.25),20);assert.equal(percentile([50,10,40,20,30],.75),40);
 assert.equal(percentile([10,20,30,40],.25),17.5);assert.equal(percentile([], .25),null);
});

test('answer and FAQ use five usable hourly salaries and never mix yearly amounts into quartiles',()=>{
 const rows=Array.from({length:6},(_,i)=>row(i,{salary:i===5?'$150,000 / year':'$'+(30+i*5)+'/hr',job_title:i===0?'Junior Registered Nurse':'Registered Nurse',sponsorship:i===1?'opt_friendly':null}));
 const facts=areaFacts(rows,target.role);assert.deepEqual(facts.pay,{unit:'hour',low:35,high:45,count:5});
 assert.equal(facts.entry,1);assert.equal(facts.visa,1);assert.equal(facts.remote,0);
 const answer=answerBlock(target,facts,date,'Arizona');assert.match(answer,/6 open Registered Nurse jobs in Arizona/);assert.match(answer,/\$35–\$45 an hour/);assert.match(answer,/1 listing mentions visa/);
 assert(wordCount(answer)>=40 && wordCount(answer)<=80);
 const faq=areaFaq(target,facts,date,'Arizona',rows);assert(faq.length>=3 && faq.length<=5);assert(faq.some(item=>item.q==='Do I need a license?'));
 assert(faq.some(item=>item.a.includes('confirm with the employer')));
});

test('sparse pay is omitted and supported entry-level questions appear without invented zero claims',()=>{
 const rows=Array.from({length:5},(_,i)=>row(i,{salary:i<4?'$40/hr':null,job_description:i===0?'New grad welcome.':null}));
 const facts=areaFacts(rows,target.role);assert.equal(facts.pay,null);
 const answer=answerBlock(target,facts,date,'Arizona');assert.doesNotMatch(answer,/Listed pay|visa sponsorship|marked remote/);assert(wordCount(answer)>=40 && wordCount(answer)<=80);
 const faq=areaFaq(target,facts,date,'Arizona',rows);assert(!faq.some(item=>item.q.startsWith('How much')));assert(faq.some(item=>item.q.startsWith('Are there entry-level')));
 const tech=areaFacts(rows.map(job=>({...job,canonical_role:'software-engineer',is_remote:true})),'software-engineer');assert.equal(tech.remote,5);
 assert.match(answerBlock({title:'Software Engineer'},tech,date,'Arizona'),/5 tech listings are marked remote/);
});

test('indexed area HTML contains directly adjacent answer, dated line, exact visible FAQ JSON-LD and no JobPosting',()=>{
 const rows=Array.from({length:5},(_,i)=>row(i,{salary:'$40/hr'}));
 const html=renderArea(target,rows,new Set(),date),faq=visibleFaq(html);
 assert.match(html,/<\/h1><p class="geo-answer">/);assert.match(html,/Updated <time datetime="2026-11-23">November 23, 2026/);
 assert(wordCount(textBlock(html))>=40 && wordCount(textBlock(html))<=80);
 const schema=schemas(html).find(item=>item['@type']==='FAQPage');assert.deepEqual(schema,faqSchema(faq));
 assert.doesNotMatch(html,/JobPosting|<Hospital>/);assert.match(html,/A &lt;Hospital&gt;/);assert.equal(faq.length,4);
 assert(html.includes('href="https://fixture.test/0"')); // partner URL untouched
});

test('FAQ data escapes closing scripts without changing visible text and thin city pages stay noindex without FAQ',()=>{
 const rows=Array.from({length:5},(_,i)=>row(i,{company:'Safe </script><script>alert(1)</script>'}));
 const html=renderArea(target,rows,new Set(),date);assert.deepEqual(schemas(html).find(s=>s['@type']==='FAQPage'),faqSchema(visibleFaq(html)));
 assert.doesNotMatch(html,/<script>alert/);
 const sparse=renderArea({...target,city:'Phoenix'},rows.slice(0,4),new Set(),date);
 assert.match(sparse,/noindex,follow/);assert(!schemas(sparse).some(s=>s['@type']==='FAQPage'));
});

test('provider names never become advertisers; licence advice is generic and only supported transport classes are mentioned',()=>{
 assert.equal(openListing(row(1,{company:'Jobg8'}),now),false);
 const facts=areaFacts([row(0),row(1,{company:'Jobg8'})],target.role);assert.equal(facts.count,1);assert(!JSON.stringify(facts).includes('Jobg8'));
 assert.match(licenseAnswer('registered-nurse',[]),/participating states/);
 assert.match(licenseAnswer('licensed-practical-nurse',[]),/LPN\/LVN/);assert.match(licenseAnswer('certified-nursing-assistant',[]),/registry/);
 assert.equal(licenseAnswer('delivery-driver',[row(1,{job_title:'Delivery Driver'})]),null);
 assert.match(licenseAnswer('cdl-truck-driver',[row(1,{job_title:'CDL-A Truck Driver'})]),/CDL-A or CDL-B/);
});

test('category hubs require 25 distinct open jobs and exclude expired, closed and duplicate rows',()=>{
 const rows=Array.from({length:25},(_,i)=>row(i));
 const rejected=[{...rows[0],id:200},{...row(201),closed_at:date},{...row(202),expires_at:'2026-11-22'},{...row(203),company:'Jobg8'}];
 assert.equal(planHubs([...rows.slice(0,24),...rejected],roles,regions,now).length,0);
 const hubs=planHubs([...rows,...rejected],roles,regions,now);assert.equal(hubs.length,1);assert.equal(hubs[0].id,'healthcare');assert.equal(hubs[0].rows.length,25);
 assert.match(hubDirectory(hubs),/href="\/jobs\/healthcare\/"/);assert.doesNotMatch(hubDirectory(hubs),/transport/);
});

test('hub answer length, real counts, indexed state links and FAQ mirror match exactly',()=>{
 const rows=Array.from({length:25},(_,i)=>row(i));const hubs=planHubs(rows,roles,regions,now);
 const pages=planPages(rows,roles,regions,now);const html=renderHub(hubs[0],pages.statePages,date);
 assert(wordCount(textBlock(html))>=60 && wordCount(textBlock(html))<=100);
 assert.match(html,/25 open healthcare jobs/);assert.match(html,/href="\/jobs\/registered-nurse\/arizona\/"/);
 assert.deepEqual(schemas(html).find(s=>s['@type']==='FAQPage'),faqSchema(visibleFaq(html)));assert.equal(visibleFaq(html).length,5);
 assert.doesNotMatch(html,/JobPosting|Jobg8/);
 const techRows=Array.from({length:25},(_,i)=>row(i,{canonical_role:'software-engineer',job_title:'Software Engineer'}));
 const techHub=planHubs(techRows,roles,regions,now)[0];assert.equal(techHub.id,'tech');
 assert.doesNotMatch(renderHub(techHub,[],date),/href="\/jobs\/software-engineer\/arizona\/"/);
});

test('generated sitemap entries all use generation lastmod, preserve static entries and exclude thin pages',()=>{
 const rows=Array.from({length:25},(_,i)=>row(i));const pages=planPages(rows,roles,regions,now);
 const paths=['/jobs/','/jobs/healthcare/',...pages.statePages.map(({target})=>'/jobs/'+target.role+'/arizona/')];
 const xml=addSitemapUrls('<urlset><url><loc>https://fortunejobsai.com/</loc><lastmod>2026-01-01</lastmod></url></urlset>',paths,date);
 assert.equal((xml.match(/<lastmod>2026-11-23<\/lastmod>/g)||[]).length,paths.length);
 assert.match(xml,/<lastmod>2026-01-01<\/lastmod>/);assert(!paths.some(path=>path.includes('transport')));
 assert.equal(addSitemapUrls(xml,paths,date),xml);assert.throws(()=>addSitemapUrls(xml,paths,'not-a-date'));
 const thin=planPages(rows.slice(0,4),roles,regions,now);assert.equal(thin.statePages.length,0);assert.equal(thin.cityPages.filter(page=>page.rows.length>=5).length,0);
});

test('near-identical salaries read as one typical figure, and large counts get thousands separators',async()=>{
 const geo=await import('../jobs/geo.mjs');
 assert.equal(geo.payRange({unit:'year',low:122975.2,high:122976.4}),'about $122,975 a year');
 assert.equal(geo.payRange({unit:'hour',low:38,high:52}),'$38–$52 an hour');
 assert.equal(geo.fmt(1048),'1,048');
 const hub={id:'healthcare',label:'Healthcare',rows:Array.from({length:1048},()=>({})),roleCounts:[{name:'Registered Nurse',count:1048}],stateCounts:[{name:'Pennsylvania',count:200}]};
 const text=geo.hubAnswer(hub,'2026-11-23');
 assert.match(text,/lists 1,048 open healthcare jobs in the United States/);
 assert.doesNotMatch(text,/across 1 role/);
});

test('NYC Business Analyst snippet uses the city name people search for',()=>{
 const nyc={role:'business-analyst',title:'Business Analyst',city:'New York',state:'NY',stateName:'New York'};
 const jobs=Array.from({length:5},(_,i)=>row(i,{job_title:'Business Analyst',canonical_role:nyc.role,location:'New York, NY'}));
 const related=new Set(['/jobs/business-analyst/new-york/','/jobs/entry-level/business-analyst/','/salaries/business-analyst/new-york/']);
 const result=renderArea(nyc,jobs,new Set(),date,[],undefined,related);
 assert.match(result,/<title>Business Analyst Jobs in NYC \| Open Listings<\/title>/);
 assert.match(result,/content="Browse open Business Analyst jobs in New York City\. Compare locations, experience requirements and listed pay/);
 assert.match(result,/<h1>Business Analyst Jobs in New York City<\/h1>/);
 assert.match(result,/Browse Business Analyst openings in New York City/);
 assert.match(result,/Related Business Analyst pages[\s\S]*New York State Business Analyst jobs[\s\S]*Entry-level Business Analyst jobs[\s\S]*New York Business Analyst salaries[\s\S]*aria-label="Open listings"/);
 assert.match(result,/aria-label="Open listings"[\s\S]*aria-label="Frequently asked questions"[\s\S]*How to use this search/);
 assert.doesNotMatch(renderArea(nyc,jobs.slice(0,4),new Set(),date),/Business Analyst Jobs in NYC \| Open Listings/);
 assert.doesNotMatch(renderArea({...nyc,city:'Buffalo'},jobs,new Set(),date),/Business Analyst Jobs in NYC \| Open Listings/);
});

test('only the indexable Seattle ML page gets the dedicated snippet and FAQ',()=>{
 const seattle={role:'machine-learning-engineer',title:'Machine Learning Engineer',city:'Seattle',state:'WA',stateName:'Washington'};
 const rows=Array.from({length:5},(_,i)=>row(i,{job_title:'Machine Learning Engineer',canonical_role:seattle.role,location:'Seattle, WA'}));
 const paths=new Set(['/jobs/machine-learning-engineer/washington/','/jobs/entry-level/machine-learning-engineer/','/jobs/remote/machine-learning-engineer/']);
 const html=renderArea(seattle,rows,new Set(),date,[],now,paths);
 const heading='Machine Learning Engineer Jobs in Seattle, WA';
 assert.match(html,new RegExp('<title>'+heading+'<\/title>'));
 assert.match(html,new RegExp('<h1>'+heading+'<\/h1>'));
 assert.match(html,/content="Browse open Machine Learning Engineer jobs in Seattle, WA\. Compare responsibilities, work arrangements and listed pay before applying\."/);
 assert.match(html,/location=Seattle%2C\+WA">Search Seattle Machine Learning Engineer jobs<\/a>/);
 assert.match(html,/Washington Machine Learning Engineer jobs<\/a>[\s\S]*Entry-level Machine Learning Engineer jobs<\/a>[\s\S]*aria-label="Open listings"/);
 assert.doesNotMatch(html,/href="\/jobs\/remote\/machine-learning-engineer\/"/);
 const faq=visibleFaq(html);
 assert.equal(faq.filter(({q})=>q==='Can I search beyond Seattle?').length,1);
 assert.deepEqual(schemas(html).find(item=>item['@type']==='FAQPage'),faqSchema(faq));
 const thin=renderArea(seattle,rows.slice(0,4),new Set(),date);
 assert.match(thin,/<meta name="robots" content="noindex,follow">/);
 assert.doesNotMatch(thin,/Can I search beyond Seattle/);
 assert.doesNotMatch(renderArea({...seattle,city:'Tacoma'},rows,new Set(),date),/Can I search beyond Seattle/);
});

test('Boston groups the verified Roche II copies and excludes the two closed Roche III listings',()=>{
 const boston={role:'machine-learning-engineer',title:'Machine Learning Engineer',city:'Boston',state:'MA',stateName:'Massachusetts'};
 const fixture=(id,fields={})=>row(id,{
  id,canonical_role:boston.role,job_title:'Machine Learning Engineer II',
  company:'Roche',location:'Boston, Suffolk County',state_code:'MA',source:'adzuna',...fields,
 });
 const postings=[fixture(57751),fixture(57750,{job_title:'Machine Learning Engineer III'}),
  fixture(57752,{job_title:'Machine Learning Engineer III'}),fixture(57753,{salary:'$110,000–$210,000'}),
  fixture(90001),fixture(90002,{company:'Other Employer'}),fixture(90003,{job_title:'Research Machine Learning Engineer'}),
  fixture(90004,{job_title:'Machine Learning Engineer III'})];
 const matched=areaListings(postings,boston,now);
 assert.deepEqual(matched.map(job=>job.id),[57753,90001,90002,90003,90004]);
 assert.equal(matched.find(job=>job.id===57753).apply_url,postings[3].apply_url);
 const backup=postings.map(job=>job.id===57753?{...job,closed_at:date}:job);
 assert.equal(areaListings(backup,boston,now)[0].id,57751);
 assert.deepEqual(areaListings(postings,{...boston,city:undefined},now),postings);
 const generated=planPages(postings,roles,regions,now).cityPages
  .find(({target})=>target.city==='Boston'&&target.role===boston.role);
 assert.deepEqual(generated.rows,[...matched].sort(newestFirst));
 const html=renderArea(generated.target,generated.rows,new Set(),date);
 assert.match(html,/Showing 5 of 5 open listings/);
 assert.equal([...html.matchAll(/<h2>Machine Learning Engineer III<\/h2>/g)].length,1);
 assert.doesNotMatch(html,/fixture\.test\/(?:57750|57752)"/);
});

test('San Jose groups all existing listings and keeps local copy scoped to the indexable URL',()=>{
 const city={role:'machine-learning-engineer',title:'Machine Learning Engineer',city:'San Jose',state:'CA',stateName:'California'};
 const jobs=Array.from({length:24},(_,i)=>row(i,{
  job_title:i===1?'University Graduate - Machine Learning Engineer':i%2?'Applied Machine Learning Engineer':'AI Engineer',
  canonical_role:city.role,location:'San Jose, CA',state_code:'CA',salary:'$160,000 / year',
 }));
 const paths=new Set(['/jobs/machine-learning-engineer/california/','/jobs/machine-learning-engineer/san-francisco-ca/','/jobs/entry-level/machine-learning-engineer/']);
 const html=renderArea(city,jobs,new Set(),date,[],now,paths);
 assert.match(html,/<title>Machine Learning Engineer Jobs in San Jose, CA<\/title>/);
 assert.match(html,/<h1>Machine Learning Engineer Jobs in San Jose, CA<\/h1>/);
 assert.match(html,/content="Browse Machine Learning Engineer jobs in San Jose, CA\. See related AI engineering roles and check experience requirements and listed pay before applying\."/);
 assert.match(html,/location=San\+Jose%2C\+CA">Search San Jose Machine Learning Engineer jobs<\/a>/);
 assert.match(html,/California ML Engineer jobs<\/a>[\s\S]*San Francisco ML Engineer jobs<\/a>[\s\S]*Entry-level ML Engineer jobs<\/a>[\s\S]*data-listing-groups/);
 const listings=html.match(/<div data-listing-groups>(.*?)<\/div>/s)[1];
 assert.match(listings,/<h2>Machine Learning Engineer openings<\/h2>[\s\S]*<h3>University Graduate - Machine Learning Engineer<\/h3>[\s\S]*<h2>Related AI engineering openings<\/h2>[\s\S]*<h3>AI Engineer<\/h3>/);
 assert.deepEqual([...listings.matchAll(/href="https:\/\/fixture\.test\/(\d+)"/g)].map(([,id])=>Number(id)).sort((a,b)=>a-b),jobs.map((_,i)=>i));
 assert.deepEqual(sanJoseMlListingGroups(jobs).flatMap(group=>group.rows).map(job=>job.id),[
  ...jobs.filter((_,i)=>i%2===1).map(job=>job.id),...jobs.filter((_,i)=>i%2===0).map(job=>job.id),
 ]);
 const faq=visibleFaq(html);
 assert.match(faq.find(item=>item.q.startsWith('Are there entry-level ')).a,/Look for “university graduate,” “new grad,” or “early career”/);
 assert.match(faq.find(item=>item.q.startsWith('How much')).a,/based on 24 listings/);
 assert.deepEqual(schemas(html).find(item=>item['@type']==='FAQPage'),faqSchema(faq));
 assert.match(renderArea(city,jobs.slice(0,4),new Set(),date),/<meta name="robots" content="noindex,follow">/);
 const other=renderArea({...city,city:'Oakland'},jobs,new Set(),date);
 assert.doesNotMatch(other,/data-listing-groups|Entry-level ML Engineer jobs<\/a>/);
 assert.match(other,/Showing 20 of 24 open listings/);
});
