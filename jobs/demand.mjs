import {entryEvidence} from './levels.mjs';
import {openListing,applicationUrl,newestFirst} from './catalogue.mjs';
import {areaFacts,areaFaq,answerBlock,dateLabel,fmt,parsedPay,percentile,payRange,narrowPay,shortPay,monthYear,snippet} from './geo.mjs';
export const stateSlug = name => name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
export const isRemote = job => job.is_remote === true || /remote/i.test(job.work_mode || '');
export function publicRows(catalogue,now) {
 const seen=new Set();return catalogue.filter(job=>{
  if(!openListing(job,now))return false;const key=applicationUrl(job.apply_url);if(seen.has(key))return false;seen.add(key);return true;
 }).sort(newestFirst);
}
function remoteModel(rows,role,date) {
 const label=role?.name || 'U.S.',target={role:role?.id || '',title:role?.name || 'remote'},facts=areaFacts(rows,target.role);
 facts.entry=rows.filter(job=>entryEvidence(job).entry && !entryEvidence(job).internship).length;
 const faq=areaFaq(target,facts,date,'the United States',rows).filter(item=>!item.q.includes('license'));
 const restriction={q:'Is every listing fully remote from any state?',a:'Check each listing; some remote jobs are limited to certain states or include location and worksite requirements. A remote label does not mean work from anywhere.'};
 const answer=`Fortune Jobs AI lists ${fmt(rows.length)} open remote ${role?role.name+' ':''}jobs, updated ${dateLabel(date)}. `+answerBlock(target,facts,date,'the United States').replace(/^Fortune Jobs AI lists[^.]+\. /,'');
 return {kind:'remote',path:'/jobs/remote/'+(role?role.id+'/':''),role:role?.id,title:role?.name,h1:role?'Remote '+label+' jobs':'Remote jobs in the United States',answer,rows,faq:[...faq.slice(0,4),restriction]};
}
export function planRemote(catalogue,roles,now,date) {
 const rows=publicRows(catalogue,now).filter(isRemote),pages=[];
 for(const role of roles){const own=rows.filter(job=>job.canonical_role===role.id);if(own.length>=10)pages.push(remoteModel(own,role,date));}
 if(rows.length>=25)pages.unshift(remoteModel(rows,null,date));return pages;
}

function entryModel(rows,role,region,date) {
 const jobs=rows.filter(job=>!entryEvidence(job).internship),internships=rows.length-jobs.length;
 const label=role?.name || 'U.S.',place=region?.name || 'the United States',facts=areaFacts(jobs,role?.id || '');
 const years=jobs.filter(job=>entryEvidence(job).years).length,noExperience=jobs.filter(job=>entryEvidence(job).noExperience).length;
 // Entry-page pay uses the same eight-listing, same-unit minimum as salary pages.
 facts.pay=salaryStats(jobs,role?.id || '');
 const target={role:role?.id || '',title:'entry-level and new-grad'+(role?' '+role.name:'')};
 const faq=areaFaq(target,facts,date,place,jobs).filter(item=>!item.q.startsWith('Are there entry-level') && !item.q.includes('license')).slice(0,4);
 if(!facts.pay)faq.splice(1,0,{q:`How much do ${target.title} jobs in ${place} pay?`,a:'There is not enough listed pay to show a range. At least 8 current listings with usable pay in the same unit are needed; hourly and yearly amounts are not mixed.'});
 faq.push({q:'Do I need experience?',a:years || noExperience?`${fmt(years)} ${years===1?'listing mentions':'listings mention'} 0–2 years and ${fmt(noExperience)} ${noExperience===1?'listing says':'listings say'} no experience required. Other requirements vary; review the original posting. A title match alone does not confirm eligibility.`:'These listings match explicit entry-level, junior, graduate or early-career titles. A title alone does not confirm an experience requirement; review the original posting.'});
 const answer=`Fortune Jobs AI lists ${fmt(jobs.length)} open entry-level and new-grad ${role?role.name+' ':''}jobs in ${place}, updated ${dateLabel(date)}. `+
  (internships?`${fmt(internships)} internship listings are shown separately and are not included in that job count. `:'')+
  'Matches use explicit junior, graduate and early-career titles or descriptions mentioning 0–2 years or no experience required. Check each original posting for requirements. This job portal is for every job seeker; all experience levels remain available.';
 return {kind:'entry-level',path:'/jobs/entry-level/'+(role?role.id+'/':'')+(region?stateSlug(region.name)+'/':''),role:role?.id,title:role?.name,state:region?.code,stateName:region?.name,
  h1:'Entry-level and new-grad '+(role?role.name+' ':'')+'jobs'+(region?' in '+region.name:''),answer,rows,faq,count:jobs.length,internships};
}
export const NATIONAL_ENTRY_DATA_ANALYST = '/jobs/entry-level/data-analyst/';

function groupInternshipReposts(rows) {
 const seen = new Set();
 const normalize = value => String(value ?? '').trim().replace(/\s+/g,' ').toLowerCase();
 // The newest catalogue row supplies the application link. Require both the
 // same requisition reference and the same substantive text across locations.
 return rows.filter(job => {
  if (!entryEvidence(job).internship) return true;
  const description = normalize(job.job_description);
  const requisitions = [...new Set(description.match(/\b(?:jr[- ]?\d{4,}|(?:job )?(?:requisition|req)(?: id| number)?\s*[:#]\s*[a-z]*[- ]?\d{4,})\b/g) || [])];
  if (description.length < 120 || requisitions.length !== 1) return true;
  const key = JSON.stringify([normalize(job.company),normalize(job.job_title),requisitions[0],description]);
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
 });
}

export function planEntry(catalogue,roles,regions,now,date) {
 const rows=publicRows(catalogue,now).filter(job=>entryEvidence(job).entry),pages=[];
 const eligible=items=>items.filter(job=>!entryEvidence(job).internship).length>=5;
 for(const role of roles){const own=rows.filter(job=>job.canonical_role===role.id);if(eligible(own))pages.push(entryModel(role.id==='data-analyst' ? groupInternshipReposts(own) : own,role,null,date));
  for(const state of regions){const ownState=own.filter(job=>job.state_code===state.code);if(eligible(ownState))pages.push(entryModel(ownState,role,state,date));}}
 if(eligible(rows))pages.unshift(entryModel(rows,null,null,date));return pages;
}

export function salaryStats(rows,role,min=8,unit) {
 const parsed=rows.map(job=>({job,pay:parsedPay(job.salary)})).filter(item=>item.pay);
 if(!unit){const preferred=areaFacts(rows,role).pay?.unit;unit=preferred || 'year';if(parsed.filter(item=>item.pay.unit===unit).length<min)unit=unit==='hour'?'year':'hour';}
 const own=parsed.filter(item=>item.pay.unit===unit);if(own.length<min)return null;
 const amounts=own.map(item=>item.pay.midpoint),low=percentile(amounts,.25),high=percentile(amounts,.75),median=percentile(amounts,.5);
 const groups=new Map();for(const item of own){const key=item.job.company.trim().toLowerCase();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);}
 const employers=[...groups.values()].filter(items=>items.length>=2).map(items=>({name:items[0].job.company,count:items.length,median:percentile(items.map(item=>item.pay.midpoint),.5)}))
  .sort((a,b)=>b.median-a.median || a.name.localeCompare(b.name)).slice(0,5);
 return {unit,low,high,median,count:own.length,rows:own.map(item=>item.job),employers};
}
export const typicalPay = (median,unit)=>payRange({low:median,high:median,unit});
export const VIRGINIA_PT_SALARY_PATH = '/salaries/physical-therapist/virginia/';
const correctedTravelPayStates = new Set(['WV','CT']);
const weeklyPayTitle = /(?:\b(?:per|a)\s+(?:week|wk)\b|\bweekly\b|\/\s*(?:week|wk)\b)/i;
const normalizePaySampleField = value => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const payObservationKey = (job, pay=job.salary) => JSON.stringify([job.job_title, job.location, pay].map(normalizePaySampleField));
const weeklyAmount = /\$\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s*(?:to|[-–—])\s*\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?))?\s*(?:(?:per|a)\s+(?:week|wk)|weekly|\/\s*(?:week|wk))\b/gi;
const travelTitle = /\btravel(?:l?ing)?\b/i;
const agencyName = /\b(?:staffing|recruitment|recruiting|alliedtravelcareers|focus staff)\b/i;

function salaryRepostKey(job,pay) {
 const observation=payObservationKey(job,pay);
 // Keep identical generic offers from unrelated employers separate.
 if(travelTitle.test(job.job_title) || agencyName.test(job.company))return observation;
 const employer=normalizePaySampleField(job.company).replace(/,?\s+(?:inc|llc|ltd|corp)\.?$/,'');
 return JSON.stringify([observation,employer]);
}

function markSalaryObservation(seen,job,pay) {
 const key=salaryRepostKey(job,pay);
 const description=normalizePaySampleField(job.job_description);
 const descriptionKey=description.length>=120?JSON.stringify([payObservationKey(job,pay),description]):null;
 const duplicate=seen.has(key) || (descriptionKey!==null && seen.has(descriptionKey));
 seen.add(key);
 if(descriptionKey)seen.add(descriptionKey);
 return duplicate;
}

function explicitWeeklyPay(value) {
 const text=String(value ?? '');
 if(/\b(?:CAD|AUD|NZD|SGD|GBP|EUR|INR)\b|[€£₹]|\b(?:CA|C|AU|A|NZ|SG|S)\s*\$/i.test(text))return null;
 const matches=[...text.matchAll(weeklyAmount)];
 if(matches.length!==1)return null;
 const [,first,second=first]=matches[0];
 const low=Number(first.replaceAll(',','')),high=Number(second.replaceAll(',',''));
 return low>0 && high>=low && Number.isFinite(high) ? {low,high,midpoint:(low+high)/2} : null;
}

function distinctSalaryEvidence(rows) {
 const comparable=[], seen=new Set();
 const weekly={seen:new Set(),values:[]}, travel={seen:new Set(),values:[]};
 let excludedWeekly=false, collapsed=false;
 for(const job of rows){
  const explicit=explicitWeeklyPay(job.job_title);
  const weeklyDescription=String(job.job_description ?? '').match(weeklyAmount);
  if(weeklyPayTitle.test(job.job_title) || explicit || weeklyDescription){
   excludedWeekly=true;
   // Only an explicit rate in the title contributes to a weekly summary.
   // A description mentioning weekly pay is enough to exclude a mixed-unit observation.
   if(explicit){
    const sample=travelTitle.test(job.job_title)?travel:weekly;
    if(!markSalaryObservation(sample.seen,job,[explicit.low,explicit.high].join('-')))sample.values.push(explicit.midpoint);
   }
   continue;
  }
  if(!parsedPay(job.salary))continue;
  if(markSalaryObservation(seen,job)){collapsed=true;continue;}
  comparable.push(job);
 }
 const weeklyPay=[];
 for(const [kind,{values}] of [['travel',travel],['other',weekly]]){
  if(values.length>=8)weeklyPay.push({
   kind,count:values.length,low:percentile(values,.25),median:percentile(values,.5),high:percentile(values,.75),
  });
 }
 return {comparable,excludedWeekly,collapsed,weeklyPay};
}

function physicalTherapistStateSalary(rows, role, state) {
 const dedupeSample = correctedTravelPayStates.has(state.code);
 const seen = new Set();
 const comparable = rows.filter(job => {
  if(weeklyPayTitle.test(job.job_title))return false;
  if(!dedupeSample)return true;
  // Repeated advertised inputs should contribute once even when agency URLs differ.
  const key=payObservationKey(job);
  if(seen.has(key))return false;
  seen.add(key);
  return true;
 });
 const stats = salaryStats(comparable, role.id);
 // A collapsed input can have multiple agency labels. Omit employer medians for these samples.
 if(stats && dedupeSample)stats.employers=[];
 const place = state.name;
 const midpoint = stats ? typicalPay(stats.median, stats.unit) : null;
 const distribution = stats && !narrowPay(stats)
  ? ' The middle half of listed midpoints is '+payRange(stats)+'.'
  : '';
 const summary = stats
  ? 'The median listed midpoint is '+midpoint+' across '+fmt(stats.count)+' '+place+' '+(dedupeSample?'pay observations':'postings')+' with usable '+(stats.unit==='hour'?'hourly':'annual')+' pay.'+distribution
  : 'There is insufficient comparable pay in '+place+' listings to publish a physical therapist salary range.';
 return {
  kind:'salary', path:'/salaries/physical-therapist/'+stateSlug(place)+'/', role:role.id, title:role.name,
  state:state.code, stateName:place, h1:'Physical Therapist salary in '+place,
  seoTitle:'Physical Therapist Salary in '+place+' | Listed Pay',
  description:stats
   ? 'Compare listed physical therapist pay in '+place+'. See the median and sample size from job postings, then browse current openings.'
   : 'See how Fortune Jobs AI checks listed physical therapist pay in '+place+' and browse current openings. A statewide pay range requires comparable listings.',
  answer:summary+(dedupeSample?' Salary ranges require at least eight comparable pay observations in the same unit.':' Salary ranges require at least eight current listings with usable pay in the same unit.'),
  rows:stats?.rows || [], stats, limitedSample:!stats, checkedStatePay:true,
  faq:[
   {q:'What is typical physical therapist pay in '+place+'?',a:summary},
   {q:'How is the '+place+' pay range calculated?',a:'We find the midpoint of each usable listed pay range. We show the 25th to 75th percentiles when there are enough comparable listings and the figures are far enough apart.'+(dedupeSample?' Listings with matching titles, locations, and pay contribute one observation, including across agencies.':'')},
   {q:'Does the range include hourly or weekly travel pay?',a:'Hourly and annual pay are evaluated separately. We exclude postings that advertise weekly pay in the title from this '+place+' comparison.'},
  ],
 };
}

function salaryModel(rows,role,state,date,published) {
 const place=state?.name || 'the United States',h1=role.name+' salary in '+place;
 const path='/salaries/'+role.id+'/'+(state?stateSlug(state.name)+'/':'');
 const original=salaryStats(rows,role.id);
 // An existing URL can explain limited pay after cleaning the sample.
 // Weekly observations alone do not create new destinations.
 if(!original && !published.has(path))return null;
 const {comparable,excludedWeekly,collapsed,weeklyPay}=distinctSalaryEvidence(rows);
 const salaryMethodology=excludedWeekly || collapsed;
 if(!original && !salaryMethodology)return null;
 const stats=salaryMethodology?salaryStats(comparable,role.id):original;
 const methodology='Annual and hourly comparisons exclude postings that advertise weekly rates. Matching titles, locations, and pay count once when they share an employer or detailed description, or are identified as agency or travel listings. Explicit weekly rates appear separately when the sample is large enough.';
 if(!stats)return {
  kind:'salary',path,role:role.id,title:role.name,state:state?.code,stateName:state?.name,h1,
  seoTitle:role.name+' Salary in '+place.replace(/^the /,'')+' | Listed Pay',
  description:'See how listed pay is compared for '+role.name+' jobs in '+place+', and browse current openings.',
  answer:'There is insufficient comparable pay in '+place+' to publish an annual or hourly range for '+role.name+' jobs. Each range requires at least eight comparable observations in the same unit.',
  rows:[],stats:null,limitedSample:true,salaryMethodology,weeklyPay,
  faq:[{q:'Why is there no annual or hourly range?',a:'We need at least eight comparable observations in the same pay unit.'},{q:'How are weekly rates and repeat listings handled?',a:methodology}],
 };
 if(collapsed)stats.employers=[];
 const answer=`Based on ${fmt(stats.count)} ${salaryMethodology?'comparable pay observations':'current job listings that show pay'} on Fortune Jobs AI (updated ${dateLabel(date)}), listed pay for ${role.name} jobs in ${place} is ${payRange(stats)}${narrowPay(stats)?'':' (middle 50% of listed salary midpoints)'}. The median listed midpoint is ${typicalPay(stats.median,stats.unit)}. These figures describe listed pay in current postings, not a salary survey. ${salaryMethodology?methodology:'Hourly and yearly figures are not mixed or extrapolated.'}`;
 const faq=[{q:'What is typical listed pay?',a:`The median listed salary midpoint is ${typicalPay(stats.median,stats.unit)} across ${fmt(stats.count)} current postings. ${narrowPay(stats)?'Most listed midpoints are close together.':'The middle 50% is '+payRange(stats)+'.'}`}];
 if(stats.employers.length)faq.push({q:'Which employers list the highest pay?',a:stats.employers.map(company=>company.name+': '+typicalPay(company.median,stats.unit)+' (median of '+company.count+' listings)').join('; ')+'. Only employers with at least two usable listings of the same pay unit are compared.'});
 const remote=salaryStats(stats.rows.filter(isRemote),role.id,5,stats.unit),onsite=salaryStats(stats.rows.filter(job=>/^(on[ -]?site)$/i.test(job.work_mode || '') && !isRemote(job)),role.id,5,stats.unit);
 if(remote && onsite)faq.push({q:'How does remote pay compare with on-site pay?',a:`The listed midpoint median is ${typicalPay(remote.median,stats.unit)} for ${remote.count} remote listings and ${typicalPay(onsite.median,stats.unit)} for ${onsite.count} explicitly on-site listings. These are different postings, not controlled estimates of a remote-work premium.`});
 const entry=salaryStats(stats.rows.filter(job=>entryEvidence(job).entry && !entryEvidence(job).internship),role.id,5,stats.unit);
 if(entry)faq.push({q:'What pay is listed for entry-level and new-grad jobs?',a:`The median listed midpoint is ${typicalPay(entry.median,stats.unit)} from ${entry.count} entry-level and new-grad postings with usable pay. Internship listings are excluded from this comparison.`});
 if(faq.length<4)faq.push({q:'Is this a salary survey?',a:'No. The figures are listed pay in current job postings on Fortune Jobs AI, not a salary survey or a prediction of an offer. Listings without usable pay are excluded.'});
 if(faq.length<3)faq.push({q:'How is the range calculated?',a:'We parse each listed pay range to its midpoint and compute the 25th and 75th percentiles. At least eight current postings with the same pay unit are required. Near-identical ranges are shown as one approximate figure.'});
 // Search snippet: lead with the pay range, which is what the searcher asked for.
 const withMonth=role.name+' Salary in '+place.replace(/^the /,'')+': '+shortPay(stats)+' ('+monthYear(date)+')';
 const seoTitle=withMonth.length<=60?withMonth:role.name+' Salary in '+place.replace(/^the /,'')+': '+shortPay(stats);
 const description=snippet([`${role.name} jobs in ${place} list ${payRange(stats)}${narrowPay(stats)?'':' (middle 50%)'}.`,
  `Median ${typicalPay(stats.median,stats.unit)} from ${fmt(stats.count)} current postings, updated ${dateLabel(date)}.`,'Real listed pay, not a survey.']);
 const searchDescription=path==='/salaries/data-analyst/pennsylvania/'
  ? 'Compare listed pay from '+fmt(stats.count)+' Pennsylvania Data Analyst pay observations. Typical listed midpoint: '+typicalPay(stats.median,stats.unit)+'. Browse current openings.'
  : description;
 return {kind:'salary',path,role:role.id,title:role.name,state:state?.code,stateName:state?.name,h1,seoTitle,description:searchDescription,answer,rows:stats.rows,stats,faq:faq.slice(0,5),salaryMethodology,weeklyPay};
}
export function planSalary(catalogue,roles,regions,now,date,published=new Set()) {
 const rows=publicRows(catalogue,now),pages=[];
 for(const role of roles){const own=rows.filter(job=>job.canonical_role===role.id),national=salaryModel(own,role,null,date,published);if(national)pages.push(national);
  for(const state of regions){
   const local=own.filter(job=>job.state_code===state.code);
   const useCheckedPay=role.id==='physical-therapist' &&
    ((own.length && correctedTravelPayStates.has(state.code)) || (local.length && state.code==='VA'));
   const slice=useCheckedPay
    ? physicalTherapistStateSalary(local,role,state)
    : salaryModel(local,role,state,date,published);
   if(slice)pages.push(slice);
   // Preserve this previously published search destination through small samples.
   else if(national && role.id==='data-scientist' && state.code==='CO'){
    const units=local.map(job=>parsedPay(job.salary)?.unit);
    const annual=units.filter(unit=>unit==='year').length;
    const hourly=units.filter(unit=>unit==='hour').length;
    pages.push({kind:'salary',path:'/salaries/data-scientist/colorado/',role:role.id,title:role.name,
     state:state.code,stateName:state.name,h1:'Data Scientist salary in Colorado',
     seoTitle:'Data Scientist Salary in Colorado | Pay and Job Listings',
     description:'Check Colorado Data Scientist openings for listed pay, compare hourly and annual pay separately, and see why a statewide range is unavailable.',
     answer:'There is not enough listed pay to show a Colorado Data Scientist salary range. We need at least eight open listings with usable pay in the same unit. Colorado listings reviewed: '+fmt(local.length)+'. Usable annual pay: '+fmt(annual)+'. Usable hourly pay: '+fmt(hourly)+'.',
     rows:local,faq:[],limitedSample:true});
   }
  }
 }
 if(pages.length)pages.unshift({
  kind:'salary',path:'/salaries/',h1:'Listed salaries in current U.S. job postings',
  seoTitle:'U.S. Job Salaries by Role and State | Listed Pay',
  description:'Compare pay from current U.S. job postings by role and state. See how Fortune Jobs AI calculates listed salary ranges and separates weekly, hourly and annual pay.',
  answer:'Fortune Jobs AI compares pay from current U.S. job postings by role and state. A range uses at least eight comparable pay observations in the same pay period. Hourly, annual and weekly pay are shown separately where available. Check the original posting for the full range and terms.',
  rows:[],faq:[
   {q:'How does Fortune Jobs AI calculate listed salary ranges?',a:'We turn each usable posted pay range into a midpoint and compare midpoints within the same pay period. When enough comparable observations are available, the published range shows the middle half of those midpoints, from the 25th to the 75th percentile. Very close figures may appear as one approximate amount.'},
   {q:'How are repeat listings and weekly travel pay handled?',a:'We use matching titles, locations and pay, along with employer, description or agency signals where available, to identify likely repeat listings. Explicit weekly rates are shown separately where the sample supports a weekly comparison. A weekly travel rate does not contribute to an annual or hourly range.'},
   {q:'Why do some pages show limited pay data?',a:'A salary range needs at least eight comparable observations in the same pay period. Some job postings omit pay or use a different pay period. When the usable sample is too small, the page can still link you to current openings so you can check individual postings.'},
   {q:'Can I use these figures to predict an offer?',a:'These figures summarize pay advertised in job postings. An offer can depend on the employer, responsibilities, experience and location. Use the figures as a starting point for comparing openings, then check the original posting for the current pay range, schedule and other terms.'}
  ]
 });
 return pages;
}

// National all-levels role pages give each filtered role page a real same-role escape route.
export function planAllLevels(catalogue,roles,now,date,requestedRoles) {
 const rows=publicRows(catalogue,now);
 return roles.filter(role=>requestedRoles.has(role.id)).flatMap(role=>{
  const own=rows.filter(job=>job.canonical_role===role.id);if(own.length<5)return [];
  const facts=areaFacts(own,role.id),target={role:role.id,title:role.name};
  return [{kind:'all-levels',path:'/jobs/'+role.id+'/',role:role.id,title:role.name,h1:role.name+' jobs in the United States',answer:answerBlock(target,facts,date,'the United States'),rows:own,faq:areaFaq(target,facts,date,'the United States',own)}];
 });
}
