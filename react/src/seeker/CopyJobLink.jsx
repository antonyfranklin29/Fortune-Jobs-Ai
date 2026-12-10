import React,{useState} from 'react';
import {jobLink} from './jobLinks.js';

export function CopyJobLink({job}) {
  const href=jobLink(job),[copied,setCopied]=useState(''),[failed,setFailed]=useState('');
  if(!href)return null;
  async function copy(){
    try{await navigator.clipboard.writeText(href);setCopied(href);setFailed('');}
    catch{setFailed(href);setCopied('');}
  }
  return <span className="job-share"><button type="button" className="react-save" onClick={copy}>{copied===href?'Link copied':'Copy link'}</button>
    {copied===href && <span className="job-share-status" role="status">Job link copied.</span>}
    {failed===href && <label className="job-share-fallback">Copy this job link:<input aria-label="Job link" readOnly value={href} onFocus={event=>event.target.select()}/></label>}
  </span>;
}
