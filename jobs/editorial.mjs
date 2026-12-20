// Initial pages came from owner-supplied query examples and their useful hubs.
// The eight December pages were selected from the dated Dec 7 dashboard review.
export const WEEK_FOCUS_PAGES=new Set([
 '/salaries/machine-learning-engineer/', '/jobs/entry-level/machine-learning-engineer/',
 '/jobs/registered-nurse/pennsylvania/', '/jobs/entry-level/software-engineer/',
 '/salaries/data-analyst/', '/jobs/entry-level/data-analyst/',
 '/jobs/entry-level/software-engineer/virginia/', '/jobs/entry-level/business-analyst/virginia/',
]);
export const PRIORITY_PAGES=new Set([
 '/jobs/business-analyst/new-york-ny/','/jobs/business-analyst/new-york/',
 '/jobs/qa-engineer/washington-dc/','/jobs/qa-engineer/',
 '/jobs/data-analyst/raleigh-nc/','/jobs/data-analyst/washington-dc/','/jobs/data-analyst/north-carolina/',
 '/jobs/remote/','/jobs/remote/software-engineer/','/jobs/entry-level/','/jobs/entry-level/data-analyst/',
 '/salaries/','/salaries/data-analyst/','/salaries/software-engineer/','/salaries/data-analyst/texas/',
 ...WEEK_FOCUS_PAGES,
]);
const FOCUS_GUIDANCE={
 '/salaries/machine-learning-engineer/':{
  heading:'Compare ML pay with the actual role',
  text:'Machine learning titles can cover model development, evaluation or production engineering. Compare the responsibilities and seniority before treating two advertised ranges as equivalent. Listed salary midpoints exclude postings without usable pay and do not predict an offer.',
  links:[['/jobs/machine-learning-engineer/','Browse Machine Learning Engineer jobs'],['/jobs/entry-level/machine-learning-engineer/','Explore entry-level ML listings']],
 },
 '/jobs/entry-level/machine-learning-engineer/':{
  heading:'Check what an entry-level ML role involves',
  text:'Read whether the role focuses on experiments, model evaluation or deploying software. Use projects to explain your own contribution and results without claiming tools you have not used. Check education and experience requirements individually; an entry-level title does not guarantee eligibility.',
  links:[['/jobs/machine-learning-engineer/','Browse ML jobs at all experience levels'],['/salaries/machine-learning-engineer/','Compare listed Machine Learning Engineer pay'],['/jobs/entry-level/software-engineer/','Explore entry-level Software Engineer jobs']],
 },
 '/jobs/registered-nurse/pennsylvania/':{
  heading:'Check the nursing role before applying',
  text:'Compare the care setting, specialty, shift pattern and location in the original listing. Confirm the license and certification requirements stated there; a Pennsylvania location alone does not establish license eligibility. Where pay is shown, check whether it is hourly or annual and what conditions apply.',
  links:[['/jobs/registered-nurse/','Browse Registered Nurse jobs nationwide'],['/jobs/registered-nurse/new-jersey/','Explore Registered Nurse jobs in New Jersey'],['/jobs/registered-nurse/new-york/','Explore Registered Nurse jobs in New York']],
 },
 '/jobs/entry-level/software-engineer/':{
  heading:'Compare junior engineering responsibilities',
  text:'Check the programming stack, testing expectations and location before applying. Explain a project you built, the decisions you made and what you learned. Junior and graduate titles are search signals, not a promise that every listing accepts the same experience or education.',
  links:[['/jobs/software-engineer/','Browse Software Engineer jobs at all experience levels'],['/jobs/entry-level/software-engineer/virginia/','Explore entry-level Software Engineer jobs in Virginia'],['/salaries/software-engineer/','Compare listed Software Engineer pay']],
 },
 '/salaries/data-analyst/':{
  heading:'Compare analyst pay within its scope',
  text:'Compare the reporting, SQL and business responsibilities as well as seniority and location. Similar analyst titles can describe different work. The range here summarizes listed salary midpoints from the usable sample; it is not an estimate for listings that omit pay.',
  links:[['/jobs/data-analyst/','Browse current Data Analyst jobs'],['/jobs/entry-level/data-analyst/','Explore entry-level Data Analyst jobs'],['/salaries/data-analyst/texas/','Compare listed Data Analyst pay in Texas']],
 },
 '/jobs/entry-level/data-analyst/':{
  heading:'Show how you turn data into decisions',
  text:'Read which reporting tools and business tasks the listing actually names. In a project example, explain the question, the data checks and the result you communicated. Check requirements individually; a junior title does not mean the role needs no prior experience.',
  links:[['/jobs/data-analyst/','Browse Data Analyst jobs at all experience levels'],['/salaries/data-analyst/','Compare listed Data Analyst pay'],['/jobs/entry-level/business-analyst/','Explore entry-level Business Analyst jobs']],
 },
 '/jobs/entry-level/software-engineer/virginia/':{
  heading:'Check the Virginia worksite and requirements',
  text:'Confirm the city and work arrangement in each original posting rather than assuming a Virginia listing is remote. Check any education, experience or clearance requirements individually. Use the national entry-level search to broaden the location while keeping the same role and experience focus.',
  links:[['/jobs/entry-level/software-engineer/','Browse entry-level Software Engineer jobs nationwide'],['/jobs/software-engineer/virginia/','Browse Virginia Software Engineer jobs at all levels'],['/jobs/entry-level/business-analyst/virginia/','Explore entry-level Business Analyst jobs in Virginia']],
 },
 '/jobs/entry-level/business-analyst/virginia/':{
  heading:'Check the analyst work behind the title',
  text:'Look for the actual mix of requirements gathering, process work and data analysis. Explain how a project helped you clarify a problem or communicate a decision. Confirm the Virginia worksite and each listed requirement; an entry-level label alone does not establish eligibility.',
  links:[['/jobs/entry-level/business-analyst/','Browse entry-level Business Analyst jobs nationwide'],['/jobs/business-analyst/virginia/','Browse Virginia Business Analyst jobs at all levels'],['/jobs/entry-level/data-analyst/','Explore entry-level Data Analyst jobs']],
 },
};
const NEARBY={
 'new-york-ny':['jersey-city-nj','newark-nj'], 'raleigh-nc':['charlotte-nc'],
 'washington-dc':['arlington-va'], 'arlington-va':['washington-dc'],
};
const RELATED={
 'business-analyst':['data-analyst','business-intelligence-developer','product-manager'],
 'data-analyst':['business-analyst','data-scientist','business-intelligence-developer'],
 'qa-engineer':['software-engineer','security-engineer','it-support'],
 'software-engineer':['full-stack-developer','frontend-developer','backend-developer'],
};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=slug=>slug.split('-').map(word=>word==='qa'?'QA':word==='it'?'IT':word[0].toUpperCase()+word.slice(1)).join(' ');
export function editorialLinks(path,role,paths){
 if(WEEK_FOCUS_PAGES.has(path))return FOCUS_GUIDANCE[path].links.filter(([url])=>url!==path && paths.has(url));
 const tail=path.split('/').filter(Boolean).at(-1);
 const rolePaths=(RELATED[role]||[]).flatMap(id=>{
  const same='/jobs/'+id+'/'+tail+'/';const national='/jobs/'+id+'/';
  return paths.has(same)?[[same,label(id)+' jobs in this area']]:paths.has(national)?[[national,label(id)+' jobs nationwide']]:[];
 });
 const nearby=(NEARBY[tail]||[]).map(city=>['/jobs/'+role+'/'+city+'/',label(city)]).filter(([url])=>paths.has(url));
 return [...rolePaths,...nearby];
}
export function editorialSection(path,rows,role,paths){
 if(!PRIORITY_PAGES.has(path))return '';
 const own=rows.filter(row=>String(row.company || '').trim() && !/^jobg8\b/i.test(String(row.company).trim()));
 const companies=new Set(own.map(row=>row.company.trim().toLowerCase()));
 const states=new Set(own.map(row=>row.state_code).filter(Boolean));
 const terms=[['SQL',/\bsql\b/i],['Python',/\bpython\b/i],['Excel',/\bexcel\b/i],['Tableau',/\btableau\b/i],['Power BI',/\bpower\s*bi\b/i],['JavaScript',/\bjavascript\b/i],['testing',/\btesting\b/i],['AWS',/\baws\b/i]];
 const counts=terms.map(([name,re])=>[name,own.filter(job=>re.test([job.job_title,job.job_description].join(' '))).length]).filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3);
 const snapshot=own.length?`${own.length.toLocaleString('en-US')} ${own.length===1?'listing':'listings'} from ${companies.size.toLocaleString('en-US')} distinct advertised company ${companies.size===1?'name':'names'}${states.size>1?' across '+states.size+' states':''} ${own.length===1?'is':'are'} represented in this snapshot. Company names are counted as listed, not as a verified ownership group.`:'This directory links to qualifying slices of the current catalogue. Each linked page states its own sample and scope.';
 const guidance=path.startsWith('/salaries/')?'Compare the pay unit and sample size before comparing locations. These are advertised amounts from current postings; they do not measure accepted offers, total compensation or the whole labor market.':path.includes('/entry-level/')?'A junior or graduate title is a starting point. Read the original requirements and highlight only relevant coursework, projects and experience you can verify. Internship listings are labelled separately.':path.includes('/remote/')?'Check location restrictions and work hours in the original posting. Remote is a catalogue work-mode flag; it does not mean you can work from every state or country.':'Compare the actual responsibilities before broadening your search to a related role. Similar job titles can require different tools, experience and work authorization. This job portal does not guarantee eligibility or availability.';
 const links=editorialLinks(path,role,paths),focus=FOCUS_GUIDANCE[path];
 return '<section class="market"><h2>'+escape(focus?.heading || 'How to use this search')+'</h2><p>'+escape(snapshot)+'</p>'+(counts.length?'<p>Explicit mentions in this page’s available listing text: '+counts.map(([name,n])=>escape(name)+' ('+n+')').join(', ')+'. These are text mentions, not a complete skill survey.</p>':'')+'<p>'+escape(focus?.text || guidance)+'</p>'+(links.length?'<h3>'+escape(focus?'Continue with a related search':'Related roles and other cities in the region')+'</h3><ul>'+links.map(([url,name])=>'<li><a href="'+escape(url)+'">'+escape(name)+'</a></li>').join('')+'</ul>':'')+'</section>';
}

// Exact owner-approved wording; this path is deliberately not a site-wide FAQ.
export const AREA_FAQ_OVERRIDES = {
  "/jobs/software-engineer/denver-co/": [
    {
      "q": "How do I find software engineer jobs in Denver on Fortune Jobs AI?",
      "a": "Type \"Software Engineer\" and \"Denver, CO\" in the search box on the homepage and choose Quick Match. You can narrow results by date posted, experience level, job type, work mode and salary listed. No resume is needed to search. If you'd like, upload your resume to pre-fill your target role and see how well each job fits you."
    },
    {
      "q": "Do \"software developer\" jobs show up when I search for software engineer?",
      "a": "Yes. Fortune Jobs AI treats \"software engineer\" and \"software developer\" as the same kind of role, so a search for one also finds the other. Other words you add to your search still have to match. To see even more, try searching \"software developer\" too."
    },
    {
      "q": "Can I search all of Colorado, not just Denver?",
      "a": "Yes. Type \"Colorado\" or \"CO\" in the location box instead of \"Denver, CO\" to see software engineer jobs across the state. You can also open the Software Engineer jobs in Colorado page from the link on this page. Note that a Denver search shows jobs listed in Denver itself, so jobs in nearby cities like Aurora or Lakewood appear in the Colorado search."
    },
    {
      "q": "Is it free to search and apply? What does Pro add?",
      "a": "Yes, you can search and apply for free. A free account includes 10 searches in total, with up to 10 results per search, plus the free ATS resume score and the application tracker. Viewing or saving a job doesn't use a search. Pro costs $9.99 a month or $99 a year and gives you unlimited searches with 50+ results per search, plus more daily AI Coach help. Eligible new users can try Pro free for 15 days; a card is required, and the subscription starts after the trial unless you cancel."
    },
    {
      "q": "How do I apply, and how current are the listings?",
      "a": "Click Apply on any job to open the original posting on the employer's or job partner's site, then follow their application steps. Fortune Jobs AI is a job portal, not the employer, so your application goes to them, not to us. Listings are refreshed every day, and jobs we detect as closed are removed. Because a company can fill a role at any time, it's best to apply soon and check the original posting for the latest details."
    }
  ],
  "/jobs/software-engineer/texas/": [
    {
      "q": "How do I find software engineer jobs in Texas on Fortune Jobs AI?",
      "a": "Type \"Software Engineer\" and \"Texas\" (or \"TX\") in the search box on the homepage and choose Quick Match to see jobs across the state. You can narrow results by date posted, experience level, job type, work mode and salary listed. No resume is needed to search. If you'd like, upload your resume to pre-fill your target role and see how well each job fits you."
    },
    {
      "q": "Can I search a Texas city like San Antonio, Austin, Dallas or Houston?",
      "a": "Yes. Type the city in the location box, for example \"San Antonio, TX\", and choose Quick Match. Austin, Dallas and Houston also have their own Software Engineer job pages, linked from this page. A city search shows jobs listed in that city itself, so jobs in nearby suburbs appear when you search the whole state."
    },
    {
      "q": "Can I find software engineer jobs near me?",
      "a": "Fortune Jobs AI doesn't detect your location automatically, so type your city and state in the location box (for example \"Plano, TX\") and choose Quick Match. If your town has only a few listings, search \"Texas\" to see jobs across the state, or set the work mode filter to Remote."
    },
    {
      "q": "Do \"software developer\" jobs show up when I search for software engineer?",
      "a": "Yes. Fortune Jobs AI treats \"software engineer\" and \"software developer\" as the same kind of role, so a search for one also finds the other. Other words you add to your search still have to match. To see even more, try searching \"software developer\" too."
    },
    {
      "q": "Is it free to search and apply? What does Pro add?",
      "a": "Yes, you can search and apply for free. A free account includes 10 searches in total, with up to 10 results per search, plus the free ATS resume score and the application tracker. Viewing or saving a job doesn't use a search. Pro costs $9.99 a month or $99 a year and gives you unlimited searches with 50+ results per search, plus more daily AI Coach help. Eligible new users can try Pro free for 15 days; a card is required, and the subscription starts after the trial unless you cancel."
    }
  ],
  "/jobs/entry-level/data-analyst/": [
    {
      "q": "What counts as an entry-level or new-grad data analyst job on Fortune Jobs AI?",
      "a": "We include jobs whose titles say junior, entry-level, graduate, new grad, associate or early-career, or whose descriptions mention 0–2 years of experience or \"no experience required\". Senior, lead and manager roles are left out. Requirements still vary by employer, so always check the original posting before you apply."
    },
    {
      "q": "Are internships included?",
      "a": "Internships are listed on this page too, but they're labelled \"Internship\" and kept separate from entry-level jobs, so you can tell them apart at a glance. They aren't counted in the number of open jobs shown above."
    },
    {
      "q": "How do I find the newest entry-level jobs, for example ones posted in the last 3 days?",
      "a": "Search \"Data Analyst\" in Quick Match, then set Date posted to \"Past 3 days\" (you can also choose 24 hours, a week or a month) and set Experience to \"Entry level\". Add a city or state in the location box to narrow it further."
    },
    {
      "q": "Are there other entry-level analyst roles I can search?",
      "a": "Yes. Fortune Jobs AI also has entry-level pages for Business Analyst and Cybersecurity Analyst roles. You can search any other analyst title, like program analyst or reporting analyst, in Quick Match and set Experience to \"Entry level\"."
    },
    {
      "q": "How can I stand out when applying as a new grad?",
      "a": "Read each posting's requirements and highlight only the coursework, projects and experience you can show, such as SQL, Excel, Python or a dashboard you built. Check your resume with the free ATS resume score on Fortune Jobs AI before you apply, and keep track of every application with the free application tracker so you can follow up."
    }
  ],
  "/jobs/data-analyst/phoenix-az/": [
    {
      "q": "How do I find data analyst jobs in Phoenix on Fortune Jobs AI?",
      "a": "Type \"Data Analyst\" and \"Phoenix, AZ\" in the search box on the homepage and choose Quick Match. You can narrow results by date posted, experience level, job type, work mode and salary listed. No resume is needed to search. If you'd like, upload your resume to pre-fill your target role and see how well each job fits you."
    },
    {
      "q": "Can I search all of Arizona, not just Phoenix?",
      "a": "Yes. Type \"Arizona\" or \"AZ\" in the location box instead of \"Phoenix, AZ\" to see data analyst jobs across the state. You can also open the Data Analyst jobs in Arizona page from the link on this page. A Phoenix search shows jobs listed in Phoenix itself, so jobs in nearby cities like Scottsdale, Tempe or Mesa appear in the Arizona search."
    },
    {
      "q": "How much do data analyst jobs in Arizona pay?",
      "a": "See the Data Analyst salary in Arizona page, linked from this page. It shows the middle range of pay from current Arizona data analyst listings that include pay, and it's refreshed daily. These figures describe advertised pay in current postings, not a salary survey or a guaranteed offer, so always check the pay in each original posting."
    },
    {
      "q": "Are there remote data analyst jobs?",
      "a": "Yes. Open the Remote Data Analyst jobs page linked from this page, or search \"Data Analyst\" in Quick Match and set the work mode filter to Remote. Some remote jobs only hire in certain states or time zones, so check the location rules in each original posting."
    },
    {
      "q": "What related jobs can I search in Phoenix?",
      "a": "If you work with data, you can also browse Phoenix job pages for Business Analyst, Data Engineer and Data Scientist roles, linked from this page. Each page lists current openings in Phoenix, and you can search any other title the same way in Quick Match."
    }
  ],
  "/jobs/data-analyst/maryland/": [
    {
      "q": "How do I find data analyst jobs in Maryland on Fortune Jobs AI?",
      "a": "Type \"Data Analyst\" and \"Maryland\" (or \"MD\") in the search box on the homepage and choose Quick Match to see jobs across the state. You can narrow results by date posted, experience level, job type, work mode and salary listed. No resume is needed to search. If you'd like, upload your resume to pre-fill your target role and see how well each job fits you."
    },
    {
      "q": "Can I search a city like Baltimore, or nearby Washington, DC and Virginia?",
      "a": "Yes. Type the city in the location box, for example \"Baltimore, MD\", and choose Quick Match. A city search shows jobs listed in that city itself, so search \"Maryland\" to include nearby towns. Fortune Jobs AI also has Data Analyst job pages for Washington, DC and Virginia if you're open to working nearby."
    },
    {
      "q": "Are there remote data analyst jobs?",
      "a": "Yes. Open the Remote Data Analyst jobs page linked from this page, or search \"Data Analyst\" in Quick Match and set the work mode filter to Remote. Some remote jobs only hire in certain states or time zones, so check the location rules in each original posting."
    },
    {
      "q": "What related jobs can I search in Maryland?",
      "a": "If you work with data, you can also browse Maryland job pages for Business Analyst and Data Scientist roles, linked from this page. Each page lists current openings in Maryland, and you can search any other title the same way in Quick Match."
    },
    {
      "q": "Is it free to search and apply? What does Pro add?",
      "a": "Yes, you can search and apply for free. A free account includes 10 searches in total, with up to 10 results per search, plus the free ATS resume score and the application tracker. Viewing or saving a job doesn't use a search. Pro costs $9.99 a month or $99 a year and gives you unlimited searches with 50+ results per search, plus more daily AI Coach help. Eligible new users can try Pro free for 15 days; a card is required, and the subscription starts after the trial unless you cancel."
    }
  ],
  "/jobs/registered-nurse/california/": [
    {
      "q": "How do I find registered nurse jobs in California on Fortune Jobs AI?",
      "a": "Type \"Registered Nurse\" and \"California\" (or \"CA\") in the search box on the homepage and choose Quick Match to see jobs across the state. You can narrow results by date posted, job type and salary listed. No resume is needed to search. If you'd like, upload your resume to pre-fill your target role and see how well each job fits you."
    },
    {
      "q": "Can I filter nursing jobs by shift or specialty?",
      "a": "Yes. When you search a nursing role in Quick Match, extra filters appear for shift (Day, Night, Evening, PRN or Weekend) and specialty (such as ICU, ER, Med-Surg, Home Health or OR). These filters are based on the wording in each posting, so a job that doesn't mention its shift or specialty may not appear under that filter."
    },
    {
      "q": "Can I search a California city like Los Angeles or San Diego?",
      "a": "Yes. Type the city in the location box, for example \"San Diego, CA\", and choose Quick Match. A city search shows jobs listed in that city itself, so search \"California\" to include nearby towns."
    },
    {
      "q": "Are there entry-level or new-grad registered nurse jobs?",
      "a": "Yes. Open the entry-level Registered Nurse jobs page linked from this page, or set Experience to \"Entry level\" in Quick Match. Requirements still vary by employer, so always check the original posting before you apply."
    },
    {
      "q": "What other nursing jobs can I search in California?",
      "a": "Fortune Jobs AI also has California job pages for Licensed Practical Nurse (LPN) and Certified Nursing Assistant (CNA) roles. You can search any other healthcare title the same way in Quick Match."
    }
  ]
};

export function areaFaqWithEditorial(path, automatic) {
 const extra = Object.hasOwn(AREA_FAQ_OVERRIDES,path) ? AREA_FAQ_OVERRIDES[path] : null;
 if (!extra) return automatic;
 const seen = new Set(automatic.map(item=>item.q.trim().toLowerCase()));
 return [...automatic,...extra.filter(item=>{
  const key=item.q.trim().toLowerCase();
  if(seen.has(key))return false;
  seen.add(key);return true;
 })];
}
