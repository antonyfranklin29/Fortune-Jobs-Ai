import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
const f=vi.hoisted(()=>({quick:vi.fn(),recent:vi.fn(),direct:vi.fn(),live:vi.fn(),session:vi.fn(),record:vi.fn()}));
vi.mock('../shared/Shell.jsx',()=>({Header:()=>null,Footer:()=>null,MobileTabs:()=>null}));
vi.mock('./SearchForm.jsx',()=>({SearchForm:({onSort})=><button onClick={()=>onSort('newest')}>Newest</button>}));
vi.mock('./CatalogueDiscovery.jsx',()=>({SearchAlternatives:()=>null}));
vi.mock('./PartnerJobs.jsx',()=>({PartnerJobs:()=>null,partnerQuery:()=>null}));
vi.mock('./MatchPanel.jsx',()=>({MatchPanel:()=>null}));
vi.mock('./SignupNudge.jsx',()=>({SignupNudge:()=>null}));
vi.mock('../shared/ProCard.jsx',()=>({ProCard:()=>null}));
vi.mock('../shared/billing.js',()=>({PRO:{results:100,freeResults:10,freeSearches:10},isActive:()=>false,mySubscription:async()=>null}));
vi.mock('../shared/applicationMaterials.js',()=>({persistPendingMaterials:async()=>{}}));
vi.mock('../shared/supabase.js',()=>({jobKey:job=>String(job?.id),supabase:{auth:{getSession:()=>f.session()}}}));
vi.mock('./catalogue.js',()=>({guestMatchProfile:()=>null,quickMatches:(...a)=>f.quick(...a),recentJobs:(...a)=>f.recent(...a),catalogueJob:(...a)=>f.direct(...a),searchState:()=>''}));
vi.mock('./liveSearch.js',()=>({liveSearch:(...a)=>f.live(...a)}));
vi.mock('./JobViews.jsx',()=>({
 JobList:({jobs,onSelect,selected})=><div>{jobs.map((job,index)=><button key={job.id||job.apply_url} aria-pressed={index===selected} onClick={()=>onSelect(index)}>{job.job_title}</button>)}</div>,
 JobDetail:({job})=><section aria-label="Job detail"><h3>{job?.job_title || 'Select a job'}</h3></section>
}));
import {ResultsPage} from './ResultsPage.jsx';
import {jobIdentity} from './jobLinks.js';
const jobs=[{id:1,source:'adzuna',job_title:'Analyst one',posted_at:'2026-12-09',apply_url:'https://example.test/1'},
 {id:2,source:'lever',job_title:'Engineer two',posted_at:'2026-12-10',apply_url:'https://example.test/2'}];
beforeEach(()=>{
 vi.clearAllMocks();f.quick.mockResolvedValue(jobs);f.recent.mockResolvedValue(jobs);f.direct.mockResolvedValue(null);f.live.mockResolvedValue([]);f.session.mockResolvedValue({data:{session:null}});
 window.history.replaceState({},'','/results.html?mode=quick&q=Engineer');
 window.matchMedia=vi.fn(()=>({matches:false}));window.FJSourceTracking={recordSearch:f.record};
});
afterEach(async()=>{cleanup();await act(async()=>{});vi.useRealTimers();});
it('syncs card, next and previous selection to source-qualified URLs without another catalogue lookup',async()=>{
 render(<ResultsPage/>);await screen.findByRole('button',{name:'Engineer two'});
 fireEvent.click(screen.getByRole('button',{name:'Engineer two'}));
 await screen.findByRole('heading',{name:'Engineer two'});
 expect(new URLSearchParams(window.location.search).get('jobId')).toBe('2');expect(new URLSearchParams(window.location.search).get('source')).toBe('lever');
 fireEvent.click(screen.getByRole('button',{name:'Previous job'}));await screen.findByRole('heading',{name:'Analyst one'});
 expect(new URLSearchParams(window.location.search).get('jobId')).toBe('1');
 fireEvent.click(screen.getByRole('button',{name:'Next job'}));await screen.findByRole('heading',{name:'Engineer two'});
 expect(f.direct).not.toHaveBeenCalled();
});
it('loads a shared job outside the first search page and opens phone details',async()=>{
 const shared={...jobs[0],id:99,source:'usajobs',job_title:'Shared federal job'};
 window.history.replaceState({},'','/results.html?jobId=99&source=usajobs');window.matchMedia=()=>({matches:true});f.direct.mockResolvedValue(shared);
 render(<ResultsPage/>);await screen.findByRole('heading',{name:'Shared federal job'});
 expect(f.direct.mock.calls[0][0]).toEqual({id:'99',source:'usajobs'});expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Shared federal job');
 await waitFor(()=>expect(document.body.classList.contains('job-sheet-open')).toBe(true));expect(f.record).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'← Back'}));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(window.location.search).not.toContain('jobId');expect(document.body.classList.contains('job-sheet-open')).toBe(false);
});
it('restores a job on browser Back/Forward popstate rather than merely closing the drawer',async()=>{
 render(<ResultsPage/>);await screen.findByRole('button',{name:'Engineer two'});
 fireEvent.click(screen.getByRole('button',{name:'Engineer two'}));await screen.findByRole('heading',{name:'Engineer two'});
 f.direct.mockResolvedValue(jobs[0]);
 await act(async()=>{window.history.replaceState({},'','/results.html?jobId=1&source=adzuna');window.dispatchEvent(new PopStateEvent('popstate'));});
 await screen.findByRole('heading',{name:'Analyst one'});
 expect(screen.getByRole('button',{name:'Analyst one'}).getAttribute('aria-pressed')).toBe('true');
});
it('shows a clean unavailable banner with active alternatives and removes it when another job is selected',async()=>{
 window.history.replaceState({},'','/results.html?q=Analyst&jobId=99&source=greenhouse');render(<ResultsPage/>);
 await screen.findByRole('heading',{name:'This job posting has expired or is no longer available'});
 expect(screen.getByRole('button',{name:'Engineer two'})).toBeTruthy();expect(screen.getByRole('link',{name:'Search similar active jobs →'})).toBeTruthy();
 expect(screen.queryByRole('heading',{name:'Analyst one'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Engineer two'}));await screen.findByRole('heading',{name:'Engineer two'});
 expect(screen.queryByText('This job posting has expired or is no longer available')).toBeNull();
});
it('does not label network failures expired and retries the exact job without repeating the search',async()=>{
 window.history.replaceState({},'','/results.html?q=Analyst&jobId=1&source=adzuna');f.direct.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(jobs[0]);
 render(<ResultsPage/>);await screen.findByRole('heading',{name:'We could not load this job right now'});
 expect(screen.queryByText('This job posting has expired or is no longer available')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Retry job details'}));await screen.findByRole('heading',{name:'Analyst one'});expect(f.quick).toHaveBeenCalledTimes(1);
});
it('does not let a late direct lookup replace a newer card selection',async()=>{
 let finish;f.direct.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 window.history.replaceState({},'','/results.html?q=Engineer&jobId=99&source=greenhouse');render(<ResultsPage/>);
 await screen.findByRole('button',{name:'Engineer two'});fireEvent.click(screen.getByRole('button',{name:'Engineer two'}));await screen.findByRole('heading',{name:'Engineer two'});
 await act(async()=>finish({...jobs[0],id:99,source:'greenhouse',job_title:'Old request'}));
 expect(screen.getByRole('heading',{name:'Engineer two'})).toBeTruthy();expect(screen.queryByRole('heading',{name:'Old request'})).toBeNull();
});
it('finds a live-only shared result beyond the free result slice using the same single live search',async()=>{
 const live=Array.from({length:20},(_,i)=>({source:'whatjobs',live_partner:'WhatJobs',job_title:'Live job '+i,apply_url:'https://whatjobs.test/'+i}));
 const target=live[18],identity=jobIdentity(target);f.live.mockResolvedValue(live);
 window.history.replaceState({},'','/results.html?mode=live&q=Engineer&jobId='+identity.id+'&source=whatjobs');render(<ResultsPage/>);
 await screen.findByRole('heading',{name:'Live job 18'});expect(f.live).toHaveBeenCalledTimes(1);expect(f.live.mock.calls[0][4]).toBe(20);expect(f.live.mock.calls[0][5]).toBe(true);
});
it('validates malformed links without running an arbitrary direct lookup',async()=>{
 window.history.replaceState({},'','/results.html?jobId=bad&source=lever');render(<ResultsPage/>);
 await screen.findByRole('heading',{name:'This job link is not valid'});expect(f.direct).not.toHaveBeenCalled();
});
it.each(['catalogue','live'])('bounds a stalled %s shared lookup and never calls it expired',async kind=>{
 vi.useFakeTimers();
 const identity=kind==='live'?{id:'live-'+'a'.repeat(32),source:'whatjobs'}:{id:'1',source:'adzuna'};
 if(kind==='live')f.live.mockImplementationOnce(()=>new Promise(()=>{}));else f.direct.mockImplementationOnce(()=>new Promise(()=>{}));
 window.history.replaceState({},'','/results.html?mode='+(kind==='live'?'live':'quick')+'&q=Engineer&jobId='+identity.id+'&source='+identity.source);
 render(<ResultsPage/>);await act(async()=>{await vi.advanceTimersByTimeAsync(12001);});
 expect(screen.getByRole('heading',{name:'We could not load this job right now'})).toBeTruthy();
 expect(screen.queryByText('This job posting has expired or is no longer available')).toBeNull();
});
