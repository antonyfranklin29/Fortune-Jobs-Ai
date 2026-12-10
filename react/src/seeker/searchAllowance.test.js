import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeSearch, searchReceipt } from './searchAllowance.js';

const free = { allowed:true,plan:'free',used:1,remaining:9,result_limit:10 };
function client(data = free) { return { auth:{getSession:vi.fn(async()=>({data:{session:{user:{id:'account-a'}}}}))},rpc:vi.fn(async()=>({data})) }; }
beforeEach(()=>window.history.replaceState({},'', '/results.html?mode=quick&q=Engineer'));
describe('account search allowance',()=>{
  it('persists one receipt for retries, reloads and job card navigation, but not a new search',()=>{
    const query={mode:'quick',q:'Engineer',location:'Texas',resume_id:'private'};
    const first=searchReceipt(query);
    expect(first.key).not.toContain('private');
    expect(searchReceipt(query)).toEqual(first);
    window.history.pushState({...window.history.state},'', '/results.html?jobId=1&source=lever');
    expect(searchReceipt(query)).toEqual(first);
    expect(searchReceipt({...query,location:'Virginia'}).id).not.toBe(first.id);
    window.history.replaceState({},'', '/results.html?q=Engineer');
    expect(searchReceipt(query).id).not.toBe(first.id);
  });
  it('uses the signed-in RPC and sends no client plan, user ID or editable count',async()=>{
    const db=client();const result=await authorizeSearch({q:'Engineer'},{client:db});
    expect(result.remaining).toBe(9);
    expect(db.rpc.mock.calls[0][0]).toBe('search_allowance');
    expect(Object.keys(db.rpc.mock.calls[0][1])).toEqual(['p_request_id','p_query_key']);
    expect(db.rpc.mock.calls[0][1].p_request_id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('preserves the signed-out preview without writing usage',async()=>{
    const db=client();db.auth.getSession.mockResolvedValue({data:{session:null}});
    expect(await authorizeSearch({q:'Engineer'},{client:db})).toMatchObject({plan:'guest',result_limit:10});
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it('does not charge home previews or direct job views even when Free is exhausted',async()=>{
    const db=client({...free,allowed:false,used:10,remaining:0});
    expect((await authorizeSearch({jobId:'12'},{charge:false,client:db})).allowed).toBe(true);
    expect(db.rpc.mock.calls[0][1]).toEqual({p_request_id:null,p_query_key:null});
    expect((await authorizeSearch({q:'new search'},{client:db})).allowed).toBe(false);
  });
  it('accepts Pro without a lifetime search cap, retaining the existing result limit',async()=>{
    expect(await authorizeSearch({q:'Engineer'},{client:client({allowed:true,plan:'pro',remaining:null,result_limit:100})})).toMatchObject({plan:'pro',result_limit:100});
  });
  it.each([null,{}, {...free,result_limit:100}, {...free,used:11}, {...free,remaining:10}])('fails closed on an invalid allowance response: %j',async data=>{
    await expect(authorizeSearch({q:'Engineer'},{client:client(data)})).rejects.toThrow('search allowance');
  });
  it('does not treat an unavailable RPC or auth service as an exhausted plan',async()=>{
    const db=client();db.rpc.mockResolvedValue({error:{code:'PGRST202'}});
    await expect(authorizeSearch({q:'Engineer'},{client:db})).rejects.toThrow('search allowance');
    db.auth.getSession.mockResolvedValue({error:new Error('offline')});
    await expect(authorizeSearch({q:'Engineer'},{client:db})).rejects.toThrow('search allowance');
  });
  it('does not spend an allowance after cancellation',async()=>{
    const db=client(),controller=new AbortController();controller.abort();
    await expect(authorizeSearch({q:'Engineer'},{client:db,signal:controller.signal})).rejects.toThrow('Aborted');
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
