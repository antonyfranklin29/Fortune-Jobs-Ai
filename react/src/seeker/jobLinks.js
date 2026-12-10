// Query routes work on GitHub Pages without a server rewrite. Never encode
// resume/session IDs, Apply URLs, or provider credentials in a shared link.
const CONTEXT = ['mode','q','location','country','date_posted','experience','job_type','work_mode','company','salary','salary_min','industry','category','sector','shift','license','specialty','sponsorship','location_scope','region','city'];
const sourceName = value => /^[a-z][a-z0-9_-]{0,49}$/.test(String(value || '')) ? String(value) : '';

// Live providers expose only a public Apply URL, not a persisted catalogue ID.
// A deterministic opaque fingerprint lets us find the identical result in the
// original live search. This is an identifier, not an authorization token.
function liveId(value) {
  const text=String(value || '');
  if (!/^https?:\/\//i.test(text)) return '';
  const hashes=[2166136261,2246822507,3266489909,668265263];
  for (let i=0;i<text.length;i++) for(let j=0;j<hashes.length;j++) hashes[j]=Math.imul(hashes[j]^text.charCodeAt(i),16777619+j*2)>>>0;
  return 'live-'+hashes.map(n=>n.toString(16).padStart(8,'0')).join('');
}
export function jobIdentity(job) {
  const source=sourceName(job?.source) || 'catalogue';
  const id=/^[1-9]\d{0,19}$/.test(String(job?.id || '')) ? String(job.id) : liveId(job?.apply_url);
  return source && id ? {id,source} : null;
}
export function readJobRoute(location=window.location) {
  const params=new URLSearchParams(location.search);
  if (!params.has('jobId') && !params.has('source')) return null;
  const id=params.get('jobId') || '',source=sourceName(params.get('source'));
  return source && /^(?:[1-9]\d{0,19}|live-[a-f0-9]{32})$/.test(id) ? {id,source} : {invalid:true};
}
export function matchesJobRoute(job,route) {
  const identity=jobIdentity(job);
  return Boolean(identity && route && identity.id===route.id && identity.source===route.source);
}
export function jobLink(job,location=window.location) {
  const identity=jobIdentity(job);
  if (!identity) return '';
  const current=new URL(location.href), url=new URL('/results.html',current.origin);
  // Keep identity first, including through the existing length-bounded login return URL.
  url.searchParams.set('jobId',identity.id);url.searchParams.set('source',identity.source);
  for(const key of CONTEXT) if(current.searchParams.has(key)) url.searchParams.set(key,current.searchParams.get(key).slice(0,200));
  if(!url.searchParams.get('q')) url.searchParams.set('q',String(job.job_title || '').slice(0,120));
  if(!url.searchParams.get('location') && job.location) url.searchParams.set('location',String(job.location).slice(0,120));
  if(!url.searchParams.get('mode')) url.searchParams.set('mode',job.live_partner ? 'live':'quick');
  if(!url.searchParams.get('country') && job.country) url.searchParams.set('country',job.country);
  url.searchParams.set('jobId',identity.id);url.searchParams.set('source',identity.source);
  return url.href;
}
export function isOpenJob(job,now=Date.now()) {
  return Boolean(job && job.closed_at==null && (job.expires_at==null || Date.parse(job.expires_at)>now));
}
