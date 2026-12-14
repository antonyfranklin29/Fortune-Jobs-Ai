import { assert, assertEquals } from './deno/assert.ts';
import { proPlan, matchesProPrice } from '../supabase/functions/billing/stripe.ts';
import { render } from '../supabase/functions/account-email/templates.mjs';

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

Deno.test('checkout uses the yearly price, allows local trial upgrades, refuses bad/missing prices', async () => {
  const original=globalThis.fetch;
  let plan='trial', pricePresent=true, amount=9900;
  const writes: {url:string,body:URLSearchParams}[]=[];
  globalThis.fetch=(async (input:RequestInfo|URL, init:RequestInit={})=>{
    const url=String(input), method=init.method||'GET';
    const response=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
    if(url.endsWith('/auth/v1/user')) return response({id:'fixture-user',email:'test@example.test',email_confirmed_at:'2026-12-14'});
    if(url.includes('/subscriptions?')) return response([]);
    if(url.endsWith('/rpc/pro_access_for')) return response({plan,source:plan==='pro'?'stripe':'trial'});
    if(url.includes('api.stripe.com/v1/prices?')) return response({data:pricePresent?[{id:'price_annual',active:true,type:'recurring',currency:'usd',unit_amount:amount,recurring:{interval:'year',interval_count:1}}]:[]});
    if(method==='POST' && url.includes('api.stripe.com/')) {
      writes.push({url,body:new URLSearchParams(String(init.body))});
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
    assertEquals((await handler(new Request('https://edge.example.test',{method:'POST'}))).status,401);
  } finally { globalThis.fetch=original; }
});
