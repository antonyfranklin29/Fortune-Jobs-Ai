import React from 'react';
import { cleanup,render,screen,fireEvent,waitFor } from '@testing-library/react';
import { beforeEach,afterEach,it,expect,vi } from 'vitest';
const f=vi.hoisted(()=>({authorize:vi.fn(),quick:vi.fn(),live:vi.fn(),recent:vi.fn()}));
vi.mock('../shared/Shell.jsx',()=>({Header:()=>null,Footer:()=>null,MobileTabs:()=>null}));
vi.mock('./SearchForm.jsx',()=>({SearchForm:()=>null}));
vi.mock('./CatalogueDiscovery.jsx',()=>({SearchAlternatives:()=>null}));
vi.mock('./PartnerJobs.jsx',()=>({partnerQuery:()=>null}));
vi.mock('./MatchPanel.jsx',()=>({MatchPanel:()=>null}));
vi.mock('./SignupNudge.jsx',()=>({SignupNudge:()=>null}));
vi.mock('../shared/ProCard.jsx',()=>({ProCard:({allowance})=><p>Plan balance: {allowance?.remaining}</p>}));
vi.mock('../shared/billing.js',()=>({PRO:{results:100},isActive:()=>false,mySubscription:async()=>null}));
vi.mock('../shared/supabase.js',()=>({jobKey:job=>String(job?.id),supabase:{auth:{getSession:async()=>({data:{session:null}})}}}));
vi.mock('./searchAllowance.js',()=>({authorizeSearch:(...a)=>f.authorize(...a)}));
vi.mock('./catalogue.js',()=>({guestMatchProfile:()=>null,quickMatches:(...a)=>f.quick(...a),recentJobs:()=>f.recent(),catalogueJob:async()=>null,searchState:()=>''}));
vi.mock('./liveSearch.js',()=>({liveSearch:(...a)=>f.live(...a)}));
vi.mock('./JobViews.jsx',()=>({JobList:({jobs})=><div>{jobs.map(job=><p key={job.id}>{job.job_title}</p>)}</div>,JobDetail:()=>null}));
import {ResultsPage} from './ResultsPage.jsx';
beforeEach(()=>{
  vi.clearAllMocks();window.history.replaceState({},'','/results.html?mode=quick&q=Engineer');
  window.matchMedia=()=>({matches:false});
  f.authorize.mockResolvedValue({allowed:true,plan:'free',used:1,remaining:9,result_limit:10});
  f.quick.mockResolvedValue(Array.from({length:20},(_,i)=>({id:i+1,source:'lever',job_title:'Role '+i,apply_url:'https://test.invalid/'+i})));
  f.live.mockResolvedValue([]);f.recent.mockResolvedValue([]);
});
afterEach(cleanup);
it.each(['quick','live'])('stops an eleventh %s search before querying the catalogue or partners',async mode=>{
  window.history.replaceState({},'','/results.html?mode='+mode+'&q=Engineer');
  f.authorize.mockResolvedValue({allowed:false,plan:'free',used:10,remaining:0,result_limit:10});
  render(<ResultsPage/>);await screen.findByText('You’ve used your 10 Free searches');
  expect(f.quick).not.toHaveBeenCalled();expect(f.live).not.toHaveBeenCalled();expect(f.recent).not.toHaveBeenCalled();
  expect(screen.queryByText(/No recent listings/)).toBeNull();expect(screen.getByText('Plan balance: 0')).toBeTruthy();
  expect(await screen.findByRole('dialog',{name:'Keep your search moving'})).toBeTruthy();
});
it('lets an exhausted user dismiss and reopen the plans without another search request',async()=>{
  f.authorize.mockResolvedValue({allowed:false,plan:'free',used:10,remaining:0,result_limit:10});
  render(<ResultsPage/>);await screen.findByRole('dialog');
  expect(document.getElementById('search-upgrade-message').textContent).toContain('We hope Fortune Jobs AI’s features');
  expect(screen.getByText('unstoppable',{selector:'strong'})).toBeTruthy();
  expect(screen.getByText('unlimited searches',{selector:'strong'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Not now'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole('button',{name:'Compare plans'}));
  fireEvent.click(screen.getByRole('button',{name:'Compare plans'}));
  await screen.findByRole('dialog');
  fireEvent(screen.getByRole('dialog'),new Event('cancel',{cancelable:true}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(f.authorize).toHaveBeenCalledTimes(1);expect(f.quick).not.toHaveBeenCalled();expect(f.live).not.toHaveBeenCalled();
});
it('allows the tenth search, shows only ten results and keeps its plan offer visible',async()=>{
  f.authorize.mockResolvedValue({allowed:true,plan:'free',used:10,remaining:0,result_limit:10});
  render(<ResultsPage/>);await screen.findByText('10 jobs found');
  expect(f.quick.mock.calls[0][3]).toBe(10);expect(screen.queryByText('Role 10')).toBeNull();
  expect(screen.getByText('Plan balance: 0')).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('retains the Pro result limit without imposing a search cap',async()=>{
  f.authorize.mockResolvedValue({allowed:true,plan:'pro',remaining:null,result_limit:100});
  render(<ResultsPage/>);await screen.findByText(/20 jobs found/);expect(f.quick.mock.calls[0][3]).toBe(100);
});
it('keeps an allowance service failure retryable without searching or calling it a quota error',async()=>{
  f.authorize.mockRejectedValueOnce(new Error('Could not check your search allowance. Please try again.'));
  render(<ResultsPage/>);await screen.findByRole('alert');expect(f.quick).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Retry search'}));
  await screen.findByText('10 jobs found');expect(f.quick).toHaveBeenCalledTimes(1);
});
it('does not count shared details or a home preview as a new search',async()=>{
  window.history.replaceState({},'','/results.html?jobId=99&source=lever');
  const page=render(<ResultsPage/>);await waitFor(()=>expect(f.authorize).toHaveBeenCalled());
  expect(f.authorize.mock.calls[0][1].charge).toBe(false);page.unmount();f.authorize.mockClear();
  window.history.replaceState({},'','/');render(<ResultsPage/>);
  await waitFor(()=>expect(f.authorize).toHaveBeenCalled());expect(f.authorize.mock.calls[0][1].charge).toBe(false);
});
