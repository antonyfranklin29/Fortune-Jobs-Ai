import {test} from 'node:test';import assert from 'node:assert/strict';
import {editorialSection,editorialLinks,PRIORITY_PAGES,WEEK_FOCUS_PAGES} from '../jobs/editorial.mjs';
import {renderArea,renderDemand} from '../scripts/build-job-seo.mjs';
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
