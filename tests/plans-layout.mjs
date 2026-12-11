// Local build + synthetic account/catalogue/RPC. QA_LIVE=1 reads live same-origin
// static GETs after release; APIs remain fixtures in both modes. No real login,
// provider, payment, email, telemetry or production database call is permitted.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),output=resolve(process.env.QA_OUTPUT || join(root,'..','plans-1210-qa'));
const live=process.env.QA_LIVE==='1';
const rootExport=process.env.QA_ROOT_EXPORT==='1';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined});
const user={id:'00000000-0000-4000-8000-000000000001',email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',user_metadata:{}};
const token=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:user.id,exp:2090000000,role:'authenticated'})).toString('base64url')+'.test-only-not-a-real-token';
const rows=Array.from({length:20},(_,i)=>({id:i+1,source:'greenhouse',canonical_role:'data-analyst',job_title:'Data Analyst '+(i+1),company:'Demo company '+(i+1),location:'New York, NY',country:'us',posted_at:new Date().toISOString(),closed_at:null,expires_at:null,apply_url:'https://employer.example/job/'+i,job_description:'Data analysis with SQL and Python. Synthetic listing for isolated UI checks only.'}));
const report=[];
try{
 for(const [name,width,remaining,plan] of [['phone',390,9,'free'],['desktop',1440,9,'free'],['exhausted',390,0,'free'],['exhausted-desktop',1440,0,'free'],['pro',390,null,'pro']]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],receipts=[],catalogue=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(({user,token})=>{
   localStorage.setItem('sb-hqgakkcxcyspqhnlnscv-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture-only',expires_at:2090000000,expires_in:9999999,token_type:'bearer',user}));
   localStorage.setItem('fj_optional_analytics_v1',JSON.stringify({choice:'deny',at:Date.now()}));
  },{user,token});
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.hostname==='fortunejobsai.com'){
    if(live)return request.method()==='GET'?route.continue():route.abort();
    const relative=url.pathname==='/'?'index.html':url.pathname.slice(1);
    for(const base of rootExport?[root]:[join(root,'react','dist'),root]){
     const file=resolve(base,relative);if(!file.startsWith(resolve(base)+sep))continue;
     try{return await route.fulfill({status:200,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'}[extname(file)] || 'application/octet-stream',body:await readFile(file)});}catch(error){if(!['ENOENT','EISDIR'].includes(error.code))throw error;}
    }
    return route.fulfill({status:404,body:'Not found'});
   }
   if(url.hostname.endsWith('.supabase.co')){
    let data=[];
    if(url.pathname.endsWith('/rpc/search_allowance')){
     receipts.push(request.postDataJSON());
     data={allowed:plan==='pro' || remaining>0,plan,remaining,result_limit:plan==='pro'?100:10,...(plan==='free' && {used:10-remaining})};
    }else if(url.pathname.endsWith('/pre_scraped_jobs')){catalogue.push(request.url());data=url.searchParams.has('id')?rows.slice(0,1):rows;}
    else if(url.pathname.endsWith('/profiles'))data={};
    else if(url.pathname.endsWith('/subscriptions'))data=plan==='pro'?{status:'active',current_period_end:'2027-01-01T00:00:00Z'}:null;
    else if(url.pathname.endsWith('/user'))data=user;
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
   }
   return route.abort();
  });
  await page.goto('https://fortunejobsai.com/results.html?mode=quick&q=Data+Analyst&country=us',{waitUntil:'networkidle'});
  if(plan==='pro'){
   await page.getByText('Active ✓',{exact:true}).waitFor();assert.equal(receipts.length,1);assert(catalogue.length>0);
  }else{
   await page.getByRole('table').waitFor();
   assert.equal(await page.getByRole('columnheader',{name:/Free/}).count(),1);
   assert.equal(await page.getByRole('columnheader',{name:/Pro/}).count(),1);
   assert((await page.getByRole('table').textContent()).includes('10total · no reset'));
   if(remaining===0){
    await page.getByText('You’ve used your 10 Free searches',{exact:true}).waitFor();assert.equal(catalogue.length,0);
     const dialog=page.getByRole('dialog',{name:'Keep your search moving'});
     await dialog.waitFor();assert(await dialog.evaluate(element=>element.matches(':modal')),'native modal focus/inert behavior');
     const box=await dialog.boundingBox();assert(box.x>=15 && box.x+box.width<=width-15 && box.y>=15 && box.y+box.height<=829,'popup is centered with safe viewport margins');
     assert((await dialog.textContent()).includes('When you’re ready, choose Pro for unlimited searches'));
     await page.keyboard.press('Tab');assert(await dialog.evaluate(element=>element.contains(document.activeElement)),'keyboard focus remains inside modal');
     await page.screenshot({path:join(output,name+'-popup.png')});
     await dialog.getByRole('button',{name:'Subscribe to Pro',exact:true}).scrollIntoViewIfNeeded();
     const button=await dialog.getByRole('button',{name:'Subscribe to Pro',exact:true}).boundingBox();
     assert(button.y>=0 && button.y+button.height<=844,'upgrade action is reachable without clipping');
     await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
     assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Compare plans','dismissal restores focus');
     await page.getByRole('button',{name:'Compare plans',exact:true}).click();await dialog.waitFor();
     await dialog.getByRole('button',{name:'Not now',exact:true}).click();await dialog.waitFor({state:'hidden'});
     assert.equal(receipts.length,1,'reopening the offer never runs another search');
   }else{
    await page.getByRole('heading',{name:'10 jobs found',exact:true}).waitFor();
    const first=receipts[0];await page.reload({waitUntil:'networkidle'});await page.getByRole('table').waitFor();
    assert.equal(receipts.at(-1).p_request_id,first.p_request_id,'refresh reuses the server receipt');
   }
   const card=page.locator('.plan-comparison');await card.screenshot({path:join(output,name+'-comparison.png')});
   const geometry=await card.evaluate(element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};});
   assert(geometry.left>=0 && geometry.right<=width && geometry.scrollWidth<=width,'comparison stays within viewport');
   await page.getByRole('button',{name:'Subscribe to Pro',exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:join(output,name+'-screen.png')});
  }
  if(width===390){
   const saved=page.locator('nav.mobile-tabs').getByRole('link',{name:'Saved',exact:true});
   const hit=await saved.evaluate(element=>{const r=element.getBoundingClientRect();return element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
   assert(hit,'Saved tab is not obscured');
  }
  assert.deepEqual(errors,[]);report.push({name,width,remaining,plan,receiptCalls:receipts.length,catalogueCalls:catalogue.length,passed:true});
  await context.close();
 }
 await writeFile(join(output,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,mode:live?'live static GETs with API fixtures':rootExport?'local root export with API fixtures':'local build with API fixtures',report,artifacts:output},null,2));
}finally{await browser.close();}
