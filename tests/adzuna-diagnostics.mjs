import test from 'node:test';
import assert from 'node:assert/strict';
import {providerDiagnostic} from '../supabase/functions/job-ingest/provider-diagnostics.mjs';

test('classify a timeout with fixed fields, never credentials, URLs or raw headers',async()=>{
  const body=JSON.stringify({error:'Upstream query timeout',app_key:'PRIVATE-KEY-EXAMPLE',app_id:'PRIVATE-ID',url:'https://secret.example/?app_key=PRIVATE-KEY-EXAMPLE'});
  const result=await providerDiagnostic(new Response(body,{status:503,headers:{'content-type':'application/json','retry-after':'30','age':'4','x-secret':'PRIVATE-KEY-EXAMPLE','server':'unrecognized-secret-server'}}));
  assert.deepEqual(result,{status:503,category:'upstream_timeout',format:'json',server:'other',retry_after_seconds:30,cache_age_seconds:4});
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|https|app_key|unrecognized/);
});
for(const [status,body,expected] of [
  [429,'arbitrary text','rate_limit'],[503,'Monthly quota exceeded','rate_limit'],
  [503,'usage limits are exceeded','rate_limit'],[503,'Adzuna::API::Exception::TooManyRequests','rate_limit'],
  [503,'Request throttled','rate_limit'],
  [503,'Service unavailable','service_unavailable'],[503,'Planned maintenance','maintenance'],
  [403,'Forbidden access denied','access_restricted'],[400,'Unknown location supplied','invalid_location'],
  [503,'Query too complex','invalid_query'],[503,'Bot detection challenge','access_challenge'],
  [503,'PRIVATE-KEY-EXAMPLE','unclassified']
])test(`provider category ${expected} for HTTP${status}`,async()=>{
  assert.equal((await providerDiagnostic(new Response(body,{status}))).category,expected);
});
test('read only a bounded prefix and cancel the remaining stream',async()=>{
  let pulls=0,cancelled=false;
  const stream=new ReadableStream({pull(c){pulls++;c.enqueue(new TextEncoder().encode('x'.repeat(20000)+'timeout'));},cancel(){cancelled=true;}});
  const r=await providerDiagnostic(new Response(stream,{status:503,headers:{'retry-after':'99999999','age':'https://secret.example','server':'cloudflare','content-type':'text/html'}}));
  assert.equal(r.category,'unclassified');assert.equal(r.retry_after_seconds,86400);assert.equal(r.cache_age_seconds,null);
  assert.equal(r.server,'cloudflare');assert.equal(r.format,'html');assert.ok(cancelled);assert.ok(pulls<=2);
});
test('body read failure keeps the original HTTP status and emits no thrown text',async()=>{
  const stream=new ReadableStream({start(c){c.error(new Error('PRIVATE-KEY-EXAMPLE'));}});
  const r=await providerDiagnostic(new Response(stream,{status:503}));
  assert.equal(r.status,503);assert.equal(r.category,'unclassified');assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
});
