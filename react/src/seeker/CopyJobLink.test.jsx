import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {CopyJobLink} from './CopyJobLink.jsx';
const job={id:7,source:'lever',job_title:'Data Analyst',apply_url:'https://example.test/7'};
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('copies an exact job link, announces success and resets the label for another job',async()=>{
 const writeText=vi.fn().mockResolvedValue(undefined);vi.stubGlobal('navigator',{clipboard:{writeText}});
 const view=render(<CopyJobLink job={job}/>);
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Copy link'})));
 const url=new URL(writeText.mock.calls[0][0]);expect(url.searchParams.get('jobId')).toBe('7');expect(url.searchParams.get('source')).toBe('lever');
 expect(screen.getByRole('status').textContent).toBe('Job link copied.');
 view.rerender(<CopyJobLink job={{...job,id:8}}/>);expect(screen.getByRole('button',{name:'Copy link'})).toBeTruthy();
 vi.unstubAllGlobals();
});
it('offers a selectable link when clipboard permission is denied',async()=>{
 vi.stubGlobal('navigator',{clipboard:{writeText:vi.fn().mockRejectedValue(new Error('denied'))}});
 render(<CopyJobLink job={job}/>);
 await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Copy link'})));
 expect(new URL(screen.getByRole('textbox',{name:'Job link'}).value).searchParams.get('jobId')).toBe('7');
 expect(screen.queryByText('Job link copied.')).toBeNull();vi.unstubAllGlobals();
});
