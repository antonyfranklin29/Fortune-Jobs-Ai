import {createHash} from 'node:crypto';
export const LEGACY_JOB_LOGO = '<img src="/favicon.svg" alt="">';
export const SIZED_JOB_LOGO = '<img src="/favicon.svg" width="36" height="36" alt="">';
// Exclude only snapshot dates and relative freshness text. Job IDs, URLs, pay,
// requirements, counts, links and templates remain part of the content digest.
export function contentDigest(html, rows=[]) {
  const stable=html.replaceAll(SIZED_JOB_LOGO,LEGACY_JOB_LOGO).replace(/\b\d{4}-\d{2}-\d{2}\b/g,'DATE')
    .replace(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\b/g,'DATE')
    .replace(/\b\d+ posted in the last 7 days(?: · )?/g,'');
  return createHash('sha256').update(stable+'\n'+JSON.stringify(rows.map(row=>Object.fromEntries(Object.entries(row).filter(([key])=>!['updated_at','fetched_at','last_seen_at'].includes(key)).sort(([a],[b])=>a.localeCompare(b)))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))).digest('hex');
}
export function freshness(previous, html, date, rows=[]) {
  const digest=contentDigest(html,rows);
  return {digest,lastmod:previous?.digest===digest ? previous.lastmod : date};
}

// Static app shells change asset hashes on unrelated builds. Track the
// homepage's crawlable copy/metadata instead, including its visible FAQ.
export function staticSeoContent(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(/<link\b[^>]*>/gi,tag=>/\brel=["']canonical["']/i.test(tag)?tag:'')
    .replace(/\s+/g,' ').trim();
}
