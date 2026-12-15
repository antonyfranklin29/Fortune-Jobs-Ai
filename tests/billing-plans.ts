import { assert, assertEquals } from './deno/assert.ts';
import { proPlan, matchesProPrice, stripe, STRIPE_API_VERSION } from '../supabase/functions/billing/stripe.ts';
import { render } from '../supabase/functions/account-email/templates.mjs';

Deno.test('Stripe requests pin the sandbox-verified Checkout API contract for reads and writes', async () => {
  const original=globalThis.fetch;
  const calls: {url:string,version:string|null,key:string|null,body:string}[]=[];
  globalThis.fetch=(async (input:RequestInfo|URL, init:RequestInit={})=>{
    const headers=new Headers(init.headers);
    calls.push({url:String(input),version:headers.get('Stripe-Version'),key:headers.get('Idempotency-Key'),body:String(init.body||'')});
    return new Response(JSON.stringify({id:'fixture'}));
  }) as typeof fetch;
  try {
    await stripe('sk_test_fixture','GET','prices',{limit:1});
    await stripe('sk_test_fixture','POST','checkout/sessions',{payment_method_types:['card'],payment_method_collection:'always'},'fixture-key');
    assertEquals(STRIPE_API_VERSION,'2026-08-26.dahlia');
    assertEquals(calls.map(x=>x.version),[STRIPE_API_VERSION,STRIPE_API_VERSION]);
    assert(calls[0].url.endsWith('/prices?limit=1'));
    assertEquals(calls[1].key,'fixture-key');
    assertEquals(new URLSearchParams(calls[1].body).get('payment_method_types[0]'),'card');
  } finally {globalThis.fetch=original;}
});

Deno.test('fixed monthly/yearly amounts and strict plan allowlist', () => {
  assertEquals(proPlan().amount, 999);
  assertEquals(proPlan('yearly').amount, 9900);
  assertEquals(proPlan('yearly').interval, 'year');
  for (const invalid of ['year', 'price_evil', null, {}, 9900]) {
    let rejected=false;
    try { proPlan(invalid); } catch { rejected=true; }
    assert(rejected);
  }
  const good={ id:'price_y',active:true,unit_amount:9900,currency:'usd',type:'recurring',recurring:{interval:'year',interval_count:1} };
  assert(matchesProPrice(good,proPlan('yearly')));
  for (const bad of [{unit_amount:999},{currency:'eur'},{active:false},{recurring:{interval:'month',interval_count:1}},{recurring:{interval:'year',interval_count:2}}]) {
    assert(!matchesProPrice({...good,...bad},proPlan('yearly')));
  }
});

Deno.test('yearly receipt and failed payment copy never claim monthly pricing', () => {
  const annual=render('pro_started',{data:{interval:'year',renews:'2027-12-14'}});
  assert(annual.html.includes('$99 a year'));
  assert(!annual.html.includes('$9.99'));
  assert(annual.text.includes('$99 a year'));
  const failed=render('pro_payment_failed',{data:{interval:'year'}});
  assert(failed.text.includes('$99 payment'));
  assert(!failed.html.includes('$9.99'));
  assert(render('pro_started').text.includes('$9.99 a month'));
});

// Capture Deno.serve without opening a socket. Deno gets no --allow-net permission.
let handler: (r:Request)=>Promise<Response>;
const originalServe=Deno.serve;
Deno.serve=((fn: typeof handler)=>{handler=fn;return {};}) as typeof Deno.serve;
Deno.env.set('SUPABASE_URL','https://database.example.test');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','fixture-only');
Deno.env.set('STRIPE_SECRET_KEY','sk_live_mock_not_a_key');
await import('../supabase/functions/billing/index.ts');
Deno.serve=originalServe;

let webhook: (r:Request)=>Promise<Response>;
Deno.serve=((fn: typeof webhook)=>{webhook=fn;return {};}) as typeof Deno.serve;
Deno.env.set('STRIPE_WEBHOOK_SECRET','whsec_fixture_only');
await import('../supabase/functions/billing-webhook/index.ts');
Deno.serve=originalServe;

Deno.test('checkout fixes price, collects a card for trials, reserves idempotently and rejects unsafe requests', async () => {
  const original=globalThis.fetch;
  let plan='free', pricePresent=true, amount=9900, eligible=true;
  const writes: {url:string,body:URLSearchParams,key:string|null}[]=[];
  globalThis.fetch=(async (input:RequestInfo|URL, init:RequestInit={})=>{
    const url=String(input), method=init.method||'GET';
    const response=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
    if(url.endsWith('/auth/v1/user')) return response({id:'fixture-user',email:'test@example.test',email_confirmed_at:'2026-12-14'});
    if(url.includes('/subscriptions?')) return response([]);
    if(url.endsWith('/rpc/pro_access_for')) return response({plan,source:plan==='free'?null:'stripe',trial_eligible:eligible});
    if(url.endsWith('/rpc/reserve_pro_trial')) return response({reservation_id:'fixture-reservation',expires_at:Math.floor(Date.now()/1000)+2700});
    if(url.includes('api.stripe.com/v1/prices?')) return response({data:pricePresent?[{id:'price_annual',active:true,type:'recurring',currency:'usd',unit_amount:amount,recurring:{interval:'year',interval_count:1}}]:[]});
    if(method==='POST' && url.includes('api.stripe.com/')) {
      writes.push({url,body:new URLSearchParams(String(init.body)),key:new Headers(init.headers).get('Idempotency-Key')});
      if(url.endsWith('/customers'))return response({id:'cus_test',livemode:true});
      if(url.endsWith('/checkout/sessions'))return response({url:'https://checkout.stripe.com/test'});
      throw new Error('Forbidden Stripe write: '+url);
    }
    if(url.endsWith('/rest/v1/subscriptions') && method==='POST') return response({});
    throw new Error('Unexpected external call: '+url);
  }) as typeof fetch;
  const post=(body:unknown)=>handler(new Request('https://edge.example.test',{method:'POST',headers:{Authorization:'Bearer fixture',Origin:'https://fortunejobsai.com'},body:JSON.stringify(body)}));
  try {
    assertEquals((await post({action:'checkout',interval:'yearly',price:'evil',amount:1})).status,200);
    const checkout=writes.find(x=>x.url.endsWith('/checkout/sessions'))!;
    assertEquals(checkout.body.get('line_items[0][price]'),'price_annual');
    assert(![...checkout.body.keys()].some(k=>k.includes('trial')));
    writes.length=0;
    assertEquals((await post({action:'trial_checkout',interval:'yearly',trial_period_days:1000})).status,200);
    const trial=writes.find(x=>x.url.endsWith('/checkout/sessions'))!;
    assertEquals(trial.body.get('subscription_data[trial_period_days]'),'15');
    assertEquals(trial.body.get('payment_method_collection'),'always');
    assertEquals(trial.body.get('payment_method_types[0]'),'card');
    assertEquals(trial.body.get('subscription_data[trial_settings][end_behavior][missing_payment_method]'),'cancel');
    assertEquals(trial.key,'pro-trial-fixture-reservation');
    assert(trial.body.get('custom_text[submit][message]')!.includes('$99/year, billed annually'));
    assertEquals(trial.body.get('allow_promotion_codes'),'false');
    writes.length=0;eligible=false;
    assertEquals((await post({action:'trial_checkout',interval:'yearly'})).status,409);
    assertEquals(writes.length,0);eligible=true;
    writes.length=0;
    assertEquals((await post({action:'checkout',interval:'price_evil'})).status,400);
    assertEquals(writes.length,0);
    pricePresent=false;
    const missing=await post({action:'checkout',interval:'yearly'});
    assertEquals(missing.status,503);
    assert((await missing.json()).error.includes('Yearly billing is unavailable'));
    assertEquals(writes.length,0);
    pricePresent=true; amount=999;
    assertEquals((await post({action:'checkout',interval:'yearly'})).status,503);
    assertEquals(writes.length,0);
    amount=9900;plan='pro';
    assertEquals((await post({action:'checkout',interval:'yearly'})).status,409);
    assertEquals(writes.length,0);
    plan='trial';
    assertEquals((await post({action:'trial_checkout',interval:'yearly'})).status,409);
    assertEquals((await handler(new Request('https://edge.example.test',{method:'POST'}))).status,401);
  } finally { globalThis.fetch=original; }
});

Deno.test('trial confirmation discloses auto-renewal without claiming a paid subscription',()=>{
  const message=render('pro_trial_started',{data:{interval:'year',ends:'2026-12-29T15:00:00Z'}});
  assert(message.text.includes('$99 a year'));
  assert(message.text.includes('29 Dec 2026 15:00:00 GMT'));
  assert(message.text.includes('Cancel before'));
  assert(!message.text.includes('Thank you for subscribing'));
  assert(message.html.includes('No subscription payment has been collected'));
  assert(render('pro_cancelled',{data:{trial:true,ends:'2026-12-29T15:00:00Z'}}).text.includes('You will not be charged'));
  assert(render('pro_payment_failed',{data:{after_trial:true,interval:'year'}}).text.includes('trial ended and the first $99'));
});

Deno.test('signed webhook separates trial start, cancellation, paid invoice and failed first charge',async()=>{
  const original=globalThis.fetch;
  const mails:Record<string,any>[]=[], rows:Record<string,any>[]=[];
  const user='11111111-1111-4111-8111-111111111111';
  const sub:Record<string,any>={id:'sub_trial',customer:'cus_fixture',status:'trialing',trial_end:Math.floor(Date.now()/1000)+15*86400,current_period_end:Math.floor(Date.now()/1000)+15*86400,livemode:true,metadata:{user_id:user,site:'fortunejobsai'},items:{data:[{price:{recurring:{interval:'month'}}}]}};
  globalThis.fetch=(async(input:RequestInfo|URL,init:RequestInit={})=>{
    const url=String(input), method=init.method||'GET';
    if(url==='https://api.stripe.com/v1/subscriptions/sub_trial') return Response.json(sub);
    if(url.includes('/subscriptions?')) return Response.json([]);
    if(url.endsWith('/rest/v1/stripe_events') && method==='POST') return Response.json({});
    if(url.endsWith('/rest/v1/subscriptions') && method==='POST') {rows.push(JSON.parse(String(init.body)));return Response.json({});}
    if(url.endsWith('/functions/v1/account-email')) {mails.push(JSON.parse(String(init.body)));return Response.json({status:'mocked'});}
    throw new Error('Unexpected call: '+url);
  }) as typeof fetch;
  async function event(type:string,object:Record<string,any>) {
    const payload=JSON.stringify({id:crypto.randomUUID(),type,data:{object}}),t=Math.floor(Date.now()/1000);
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('whsec_fixture_only'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${t}.${payload}`)));
    const sig=[...mac].map(b=>b.toString(16).padStart(2,'0')).join('');
    const r=await webhook(new Request('https://edge.example.test',{method:'POST',headers:{'Stripe-Signature':`t=${t},v1=${sig}`},body:payload}));
    assertEquals(r.status,200);
  }
  try {
    await event('checkout.session.completed',{subscription:'sub_trial'});
    assertEquals(mails[0].kind,'pro_trial_started');
    assertEquals(rows[0].trial_end,new Date(sub.trial_end*1000).toISOString());
    const trialKey=mails[0].key;mails.length=0;
    sub.status='active';
    await event('customer.subscription.updated',{object:'subscription',id:'sub_trial'});
    assertEquals(mails.length,0); // no paid-start email until a real paid invoice
    await event('invoice.paid',{parent:{subscription_details:{subscription:'sub_trial'}},status:'paid',amount_paid:999});
    assertEquals(mails[0].kind,'pro_started');
    assert(mails[0].key!==trialKey);mails.length=0;
    sub.status='past_due';sub.trial_end=Math.floor(Date.now()/1000)-1;
    await event('invoice.payment_failed',{id:'in_failed',subscription:'sub_trial',period_start:sub.trial_end});
    assertEquals(mails[0].kind,'pro_payment_failed');assertEquals(mails[0].data.after_trial,true);mails.length=0;
    sub.status='trialing';sub.trial_end=Math.floor(Date.now()/1000)+86400;sub.cancel_at_period_end=true;
    await event('customer.subscription.updated',{object:'subscription',id:'sub_trial'});
    assertEquals(mails[0].kind,'pro_cancelled');assertEquals(mails[0].data.trial,true);
  } finally {globalThis.fetch=original;}
});
