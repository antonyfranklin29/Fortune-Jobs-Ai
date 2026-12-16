// Explicit, read-only snapshot refresh for the five December 4 pages. No publishing.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
import {areaListings} from '../jobs/catalogue.mjs';
import {publicRows, planEntry, planAllLevels, salaryStats} from '../jobs/demand.mjs';
import {renderArea, renderDemand} from './build-job-seo.mjs';
import {topAnswer} from '../jobs/top-answers.mjs';
import {advertiserName, dateLabel, fmt, payRange} from '../jobs/geo.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const window={};runInNewContext(await readFile(resolve(root,'config.js'),'utf8'),{window});
const config=window.FJ_CONFIG, now=Date.now(), date=new Date(now).toISOString().slice(0,10);
const base={country:'eq.us',closed_at:'is.null'};
const scoped={or:'(canonical_role.eq.accountant,and(canonical_role.eq.business-analyst,state_code.in.(AL,VA)),and(canonical_role.eq.software-engineer,state_code.eq.VA))'};
const queries=[];
async function read(select, filters={}) {
  const rows=[];
  for(let after;;) {
    const params={...base,...filters,select,order:'id.asc',limit:'1000',...(after?{id:'gt.'+after}:{})};
    const url=config.url+'/rest/v1/pre_scraped_jobs?'+new URLSearchParams(params);
    const response=await fetch(url,{headers:{apikey:config.key,Authorization:'Bearer '+config.key},signal:AbortSignal.timeout(30000),redirect:'error'});
    if(!response.ok)throw Error('Read-only catalogue fetch: HTTP '+response.status);
    const batch=await response.json();rows.push(...batch);
    if(batch.length<1000)break;
    const next=batch.at(-1).id;if(after && Number(next)<=Number(after))throw Error('Pagination stalled');after=next;
  }
  queries.push({filters:{...base,...filters},select,rows:rows.length});return rows;
}
const summaries=await read('id,salary,company');
const catalogue=await read('id,job_title,company,location,state_code,canonical_role,country,posted_at,expires_at,closed_at,source,apply_url,salary,is_remote,sponsorship,job_description,work_mode',scoped);
const pay=salaryStats(summaries.filter(job=>advertiserName(job.company)),'');
const payText=pay?`Listed pay: ${payRange(pay)} (25th–75th percentile of ${fmt(pay.count)} listed salary midpoints).`:'There is not enough listed pay to show a range.';
// The homepage only keeps the answer text: dated counts belong on nightly-refreshed pages.
const home={answer:`Fortune Jobs AI is a free job portal for U.S. college students, new graduates and job seekers. Search open jobs across the United States, compare listed pay, and match your resume to each listing. Check each original posting for current details.`};
await writeFile(resolve(root,'react/src/seeker/homeCatalogue.json'),JSON.stringify(home,null,2)+'\n');
const homeEvidence={count:summaries.length,payText};
const {roles}=JSON.parse(await readFile(resolve(root,'config/job-roles.json'),'utf8'));
const {regions}=JSON.parse(await readFile(resolve(root,'config/us-regions.json'),'utf8'));
const paths=new Set(JSON.parse(await readFile(resolve(root,'jobs/demand-pages.json'),'utf8')).paths);
const pages=[],models=planEntry(catalogue,roles.filter(role=>['business-analyst','software-engineer'].includes(role.id)),regions.filter(state=>state.code==='VA'),now,date)
  .filter(model=>model.state==='VA');
models.push(...planAllLevels(catalogue,roles,now,date,new Set(['accountant'])));
// Fail rather than silently leave an old snapshot if an entry-level page loses eligibility.
if(models.length!==3)throw Error('Expected three eligible focused pages; inspect their counts before refreshing.');
for(const model of models){
  const html=renderDemand(model,date,paths,catalogue);
  const file=resolve(root,model.path.slice(1),'index.html');await mkdir(dirname(file),{recursive:true});await writeFile(file,html);
  const facts=topAnswer({title:model.title,role:model.role,place:model.stateName || 'the United States',rows:model.rows,date,entry:model.kind==='entry-level'});
  pages.push({path:model.path,rawOpen:catalogue.filter(job=>job.canonical_role===model.role && (!model.state || job.state_code===model.state)).length,rows:model.rows.length,count:facts.count,entryCount:facts.entryCount,pay:facts.pay && {unit:facts.pay.unit,count:facts.pay.count,low:facts.pay.low,median:facts.pay.median,high:facts.pay.high}});
}
const target={role:'business-analyst',title:'Business Analyst',state:'AL',stateName:'Alabama'};
const rows=areaListings(catalogue,target,now);
await writeFile(resolve(root,'jobs/business-analyst/alabama/index.html'),renderArea(target,rows,new Set(),date,[],now,paths));
const areaFacts=topAnswer({title:target.title,role:target.role,place:target.stateName,rows,date});
pages.push({path:'/jobs/business-analyst/alabama/',rawOpen:catalogue.filter(job=>job.canonical_role===target.role && job.state_code===target.state).length,rows:rows.length,count:rows.length,entryCount:areaFacts.entryCount,pay:areaFacts.pay && {unit:areaFacts.pay.unit,count:areaFacts.pay.count,low:areaFacts.pay.low,median:areaFacts.pay.median,high:areaFacts.pay.high}});
const evidence={fetchedAt:new Date(now).toISOString(),queries,home:{count:homeEvidence.count,pay:pay && {unit:pay.unit,count:pay.count,low:pay.low,median:pay.median,high:pay.high}},pages,
  countMethod:'Homepage: all US rows with closed_at IS NULL. Focused pages: existing publicRows/areaListings validity and URL deduplication; entryEvidence excludes internships. Pay: jobs/demand.mjs salaryStats, minimum 8, interpolated p25/p50/p75; no currency or period conversion.'};
await mkdir(resolve(root,'docs/ops'),{recursive:true});
await writeFile(resolve(root,'docs/ops/top-answer-data-2026-12-04.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence,null,2));

