// Fixtures never use real tokens or an Auth service; the injected fetch is the
// complete external boundary. Run from react/ (npm test).
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {AUTH_OPTIONS} from './authOptions.js';

function legacyOptions(){
 let captured;const sentinel=new Error('configuration captured');
 const window={FJ_CONFIG:{url:'https://auth-fixture.example.test',key:'fixture-public-key'},supabase:{createClient:(_url,_key,options)=>{captured=options.auth;throw sentinel;}}};
 // VM here captures the policy; it is NOT the OS sandbox or an isolation claim.
 try{runInNewContext(readFileSync(new URL('../auth.js','file://'+process.cwd()+'/'),'utf8'),{window,console});}
 catch(error){if(error!==sentinel)throw error;}
 return captured;
}
const account={id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',email:'dummy-a@example.test'};
const encode=value=>btoa(JSON.stringify(value)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
function token(){const time=Math.floor(Date.now()/1000);return encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:account.id,aud:'authenticated',role:'authenticated',iat:time,exp:time+3600,iss:'https://auth-fixture.example.test/auth/v1'})+'.ZHVtbXktc2lnbmF0dXJl';}
function fixtureClient(options,{verifier,respond}={}){
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 const storageKey='fixture-'+crypto.randomUUID();
 if(verifier)values.set(storageKey+'-code-verifier',JSON.stringify(verifier)) // supabase-js stores JSON;
 const fetch=vi.fn(respond || (async()=>Response.json(account)));
 const client=createClient('https://auth-fixture.example.test','fixture-public-key',{global:{fetch},auth:{...options,autoRefreshToken:false,storage,storageKey}});
 return {client,fetch,values};
}
beforeEach(()=>{vi.stubGlobal('BroadcastChannel',undefined);});
afterEach(()=>{history.replaceState(null,'','/');vi.unstubAllGlobals();});

describe.each([['React',()=>AUTH_OPTIONS],['legacy',legacyOptions]])('%s callback policy',(_name,options)=>{
 it('does not adopt an unrelated implicit URL session, even if a fixture Auth endpoint would accept its token',async()=>{
  history.replaceState(null,'','/login.html#access_token='+token()+'&refresh_token=dummy-a-refresh&expires_in=3600&token_type=bearer');
  const f=fixtureClient(options());const result=await f.client.auth.getSession();
  expect(result.data.session).toBeNull();expect(f.fetch).not.toHaveBeenCalled();
  expect([...f.values.values()].some(value=>value.includes('dummy-a-refresh'))).toBe(false);
  f.client.auth.stopAutoRefresh();
 });
});

it('negative control: the prior implicit policy adopts the fixture account, so the regression check catches the old path',async()=>{
 history.replaceState(null,'','/login.html#access_token='+token()+'&refresh_token=dummy-a-refresh&expires_in=3600&token_type=bearer');
 const f=fixtureClient({...AUTH_OPTIONS,flowType:'implicit'});const result=await f.client.auth.getSession();
 expect(result.data.session?.user.id).toBe(account.id);expect(f.fetch).toHaveBeenCalledTimes(1);
 f.client.auth.stopAutoRefresh();
});


it('exchanges a browser-bound PKCE callback with the stored verifier and consumes that verifier',async()=>{
 const verifier='fixture-verifier-created-by-this-browser';
 history.replaceState(null,'','/login.html?code=fixture-authorization-code');
 const f=fixtureClient(AUTH_OPTIONS,{verifier,respond:async(url,init)=>{
  expect(new URL(url).pathname).toBe('/auth/v1/token');
  const body=JSON.parse(init.body);expect(body.auth_code).toBe('fixture-authorization-code');expect(body.code_verifier).toBe(verifier);
  return Response.json({access_token:token(),refresh_token:'dummy-a-refresh',expires_in:3600,token_type:'bearer',user:account});
 }});
 const result=await f.client.auth.getSession();expect(result.data.session?.user.id).toBe(account.id);
 expect(f.fetch).toHaveBeenCalledTimes(1);expect([...f.values.keys()].some(key=>key.endsWith('-code-verifier'))).toBe(false);
 f.client.auth.stopAutoRefresh();
});
