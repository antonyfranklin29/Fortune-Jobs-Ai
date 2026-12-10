import {describe,it,expect,vi,afterEach} from 'vitest';
import {jobIdentity,jobLink,matchesJobRoute,readJobRoute,isOpenJob} from './jobLinks.js';
import {catalogueJob} from './catalogue.js';
const job={id:123,source:'greenhouse',job_title:'Software Engineer',location:'Austin, TX',country:'us',apply_url:'https://employer.test/job/123?signature=a%2Fb+X'};
afterEach(()=>vi.unstubAllGlobals());
describe('shareable job identities',()=>{
 it.each(['adzuna','greenhouse','lever','usajobs','ashby','jobg8'])('round trips %s without exposing the Apply URL or resume session',source=>{
  const href=jobLink({...job,source},{href:'https://fortunejobsai.com/?q=Engineer&experience=Entry+level&resume_id=private&resume=1&token=secret'});
  const url=new URL(href);
  expect(url.pathname).toBe('/results.html');expect(url.searchParams.get('experience')).toBe('Entry level');
  expect(readJobRoute(url)).toEqual({id:'123',source});
  expect(href).not.toMatch(/signature|resume|private|token|secret/);
  expect(matchesJobRoute({...job,source},readJobRoute(url))).toBe(true);
  expect(matchesJobRoute({...job,source:'other'},readJobRoute(url))).toBe(false);
 });
 it('gives live listings distinct stable opaque URLs and keeps the original search context',()=>{
  const live={...job,id:undefined,source:'whatjobs',live_partner:'WhatJobs'};
  const original=live.apply_url,href=jobLink(live,{href:'https://fortunejobsai.com/results.html?mode=live&q=Software+Engineer&location=Texas'});
  expect(jobIdentity(live).id).toMatch(/^live-[a-f0-9]{32}$/);
  expect(matchesJobRoute(live,readJobRoute(new URL(href)))).toBe(true);
  expect(jobIdentity({...live,apply_url:original+'2'})).not.toEqual(jobIdentity(live));
  expect(new URL(href).searchParams.get('location')).toBe('Texas');expect(live.apply_url).toBe(original);
  expect(href).not.toContain('signature');
 });
 it('supports catalogue IDs even when the legacy source is missing',()=>{
  expect(jobIdentity({...job,source:null})).toEqual({id:'123',source:'catalogue'});
 });
 it.each(['?jobId=1&source=x),closed_at.eq.null','?jobId=NaN&source=lever','?jobId=1','?source=lever','?jobId=live-abc&source=whatjobs'])('rejects malformed identities %s',search=>{
  expect(readJobRoute({search})).toEqual({invalid:true});
 });
 it('recognizes closed and expired records',()=>{
  const now=Date.parse('2026-12-10');
  expect(isOpenJob(job,now)).toBe(true);expect(isOpenJob({...job,closed_at:'2026-12-09'},now)).toBe(false);
  expect(isOpenJob({...job,expires_at:'2026-12-09'},now)).toBe(false);
 });
});
describe('direct public catalogue lookup',()=>{
 it('reads by exact source and ID, with closure/expiry guards, without a provider call',async()=>{
  window.FJ_CONFIG={url:'https://db.test',key:'public-test-key'};
  const fetchImpl=vi.fn(async()=>Response.json([job]));
  expect((await catalogueJob({id:'123',source:'greenhouse'},undefined,fetchImpl)).id).toBe(123);
  const url=new URL(fetchImpl.mock.calls[0][0]);
  expect(url.pathname).toBe('/rest/v1/pre_scraped_jobs');expect(url.searchParams.get('id')).toBe('eq.123');
  expect(url.searchParams.get('source')).toBe('eq.greenhouse');expect(url.searchParams.get('closed_at')).toBe('is.null');
  expect(url.searchParams.get('or')).toContain('expires_at.gt.');expect(url.searchParams.get('select').split(',')).toContain('id');
  expect(fetchImpl).toHaveBeenCalledTimes(1);
 });
 it('treats a confirmed empty lookup as unavailable and rejects invalid IDs without fetching',async()=>{
  const fetchImpl=vi.fn(async()=>Response.json([]));
  expect(await catalogueJob({id:'123',source:'greenhouse'},undefined,fetchImpl)).toBeNull();
  expect(await catalogueJob({id:'1,2',source:'greenhouse'},undefined,fetchImpl)).toBeNull();expect(fetchImpl).toHaveBeenCalledTimes(1);
 });
 it('keeps a catalogue HTTP failure separate from a confirmed empty lookup',async()=>{
  const fetchImpl=vi.fn(async()=>new Response('',{status:403}));
  await expect(catalogueJob({id:'123',source:'lever'},undefined,fetchImpl)).rejects.toThrow('temporarily unavailable');
 });
 it('does not present a malformed successful response as an expired listing',async()=>{
  await expect(catalogueJob({id:'123',source:'lever'},undefined,async()=>Response.json({error:'unavailable'}))).rejects.toThrow('temporarily unavailable');
 });
});
