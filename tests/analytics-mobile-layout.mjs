// Isolated Chromium layout QA at the requested phone size. All HTTP responses
// are local build files or fixtures by default. QA_LIVE=1 reads live same-origin
// static GETs after release. APIs/Google remain intercepted in both modes:
// no production writes, account changes, provider searches or emails.
// PLAYWRIGHT_MODULE=/path/to/playwright-core CHROMIUM_PATH=/path/to/chrome
// QA_OUTPUT=/private/output node tests/analytics-mobile-layout.mjs
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(process.env.QA_OUTPUT || join(root,'..','analytics-69-qa'));
const live=process.env.QA_LIVE==='1';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined});
const row={id:1,source:'greenhouse',job_title:'Data Analyst',company:'QA fixture company',location:'New York, NY',country:'us',posted_at:new Date().toISOString(),expires_at:null,closed_at:null,apply_url:'https://employer.example/jobs/1',job_description:'A fixture listing used only for isolated navigation layout tests.'};
const report=[];
async function open(path,choice){
 const context=await browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const page=await context.newPage();const google=[];const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='fortunejobsai.com'){
   if(live)return request.method()==='GET'?route.continue():route.abort();
   let path;try{path=decodeURIComponent(url.pathname);}catch{return route.abort();}
   const relative=path==='/'?'index.html':path.endsWith('/')?path.slice(1)+'index.html':path.slice(1);
   for(const base of [join(root,'react','dist'),root]){
    const file=resolve(base,relative);if(!file.startsWith(resolve(base)+sep))continue;
    try{const body=await readFile(file);return route.fulfill({status:200,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'}[extname(file)] || 'application/octet-stream',body});}catch(error){if(!['ENOENT','EISDIR'].includes(error.code))throw error;}
   }
   return route.fulfill({status:404,body:'Not found'});
  }
  if(url.hostname.endsWith('.supabase.co')){
   const rows=url.pathname.endsWith('/pre_scraped_jobs') && url.searchParams.get('source')!=='eq.adzuna' && url.searchParams.get('source')!=='eq.jobg8'?[row]:[];
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(rows)});
  }
  if(/googletagmanager\.com|google-analytics\.com/.test(url.hostname))google.push(request.url());
  return route.abort();
 });
 if(choice)await page.addInitScript(value=>localStorage.setItem('fj_optional_analytics_v1',JSON.stringify({choice:value,at:Date.now()})),choice);
 await page.goto('https://fortunejobsai.com'+path,{waitUntil:'networkidle'});
 await page.locator('#fj-analytics-choice').waitFor({state:'attached'});
 return {page,context,google,errors};
}
async function geometry(page){return page.evaluate(()=>{
 const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
 const panel=document.querySelector('#fj-analytics-choice'),nav=document.querySelector('nav.mobile-tabs');
 const visible=Boolean(nav && getComputedStyle(nav).display!=='none' && nav.getBoundingClientRect().height);
 const p=rect(panel),n=visible?rect(nav):null;
 const saved=visible?[...nav.querySelectorAll('a')].find(a=>a.textContent.includes('Saved')):null;
 const s=saved?.getBoundingClientRect(),at=s?document.elementFromPoint(s.x+s.width/2,s.y+s.height/2):null;
 return {viewport:{width:innerWidth,height:innerHeight},panel:p,nav:n,overlaps:Boolean(n && p.left<n.right && p.right>n.left && p.top<n.bottom && p.bottom>n.top),savedReachable:saved?Boolean(at && saved.contains(at)):null};
 });}
try{
 for(const [name,path,hasMenu] of [['home','/',true],['search','/find-jobs.html',true],['results','/results.html?mode=quick&q=Data+Analyst',true],['job','/results.html?jobId=1&source=greenhouse&q=Data+Analyst',false],['job-seo','/jobs/software-engineer/texas/',false]]){
  const first=await open(path);
  assert.equal(await first.page.locator('#fj-analytics-preferences').count(),0,name+' floating preferences absent');
  assert.equal(await first.page.locator('#fj-analytics-choice').isVisible(),true,name+' first choice remains available');
  const g=await geometry(first.page);assert.deepEqual(g.viewport,{width:390,height:844});
  if(hasMenu){assert(g.nav,name+' menu present');assert(!g.overlaps,name+' first choice does not overlap menu');assert(g.savedReachable,name+' Saved tab reachable');}
  else assert(!g.nav,name+' has no visible mobile menu (existing layout)');
  assert(g.panel.top>=0 && g.panel.bottom<=844,name+' choice stays within viewport');assert.equal(first.google.length,0,name+' no Google request before consent');assert.deepEqual(first.errors,[]);
  await first.page.screenshot({path:join(output,name+'-first-visit.png')});
  if(name==='job'){
   await first.page.getByRole('button',{name:'← Back',exact:true}).click();
   const menu=await geometry(first.page);assert(menu.nav && !menu.overlaps && menu.savedReachable,'job Back restores an unobstructed Saved tab');
   await first.page.screenshot({path:join(output,'job-back-menu.png')});
   report.push({name:'job-back-menu',...menu});
  }
  if(name==='home'){
   const old=await first.page.addStyleTag({content:'#fj-analytics-choice{bottom:58px!important}'});
   const baseline=await geometry(first.page);assert(baseline.overlaps,'reproduces old 58px overlap');await old.evaluate(element=>element.remove());
   report.push({name:'old-panel-regression',overlapPixels:baseline.panel.bottom-baseline.nav.top});
  }
  await first.page.getByRole('button',{name:'Decline',exact:true}).click();
  assert.equal(await first.page.locator('#fj-analytics-choice').isVisible(),false);assert.equal(first.google.length,0);
  report.push({name,state:'first-visit',...g,googleRequests:0});await first.context.close();
  const returning=await open(path,'deny');
  assert.equal(await returning.page.locator('#fj-analytics-preferences').count(),0);assert.equal(await returning.page.locator('#fj-analytics-choice').isVisible(),false);
  if(name==='job')await returning.page.getByRole('button',{name:'← Back',exact:true}).click();
  if(hasMenu || name==='job'){const saved=returning.page.getByRole('link',{name:'Saved',exact:true});await saved.click();assert(new URL(returning.page.url()).pathname==='/profile.html',name+' Saved tap navigates');}
  assert.equal(returning.google.length,0);report.push({name,state:'returning',preferencesAbsent:true,choiceHidden:true,savedTapVerified:hasMenu || name==='job'});await returning.context.close();
 }
 const privacy=await open('/privacy.html','deny'),button=privacy.page.getByRole('button',{name:'Analytics preferences',exact:true});
 assert.equal(await button.count(),1);await button.scrollIntoViewIfNeeded();
 assert(!['fixed','sticky'].includes(await button.evaluate(element=>getComputedStyle(element).position)));
 const policy=await privacy.page.locator('body').textContent();assert(policy.includes('Analytics preferences button at the bottom of this Privacy page'));
 await button.click();assert.equal(await privacy.page.locator('#fj-analytics-choice').isVisible(),true);
 await privacy.page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 assert.equal(await privacy.page.evaluate(()=>JSON.parse(localStorage.getItem('fj_optional_analytics_v1')).choice),'allow');
 await button.click();await privacy.page.getByRole('button',{name:'Decline',exact:true}).click();
 assert.equal(await privacy.page.evaluate(()=>JSON.parse(localStorage.getItem('fj_optional_analytics_v1')).choice),'deny');
 assert.equal(await privacy.page.evaluate(()=>window['ga-disable-G-E4H3FE0NH9']),true);
 await privacy.page.screenshot({path:join(output,'privacy-inline-button.png')});
 report.push({name:'privacy',inline:true,updatedCopy:true,allowThenWithdrawVerified:true});await privacy.context.close();
 await writeFile(join(output,'results.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({passed:true,mode:live?'live static GETs with API/analytics fixtures':'local build with API/analytics fixtures',viewport:'390x844',report,artifacts:output},null,2));
}finally{await browser.close();}
