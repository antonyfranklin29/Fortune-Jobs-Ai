import { PRO } from '../shared/billing.js';

// An allowance belongs to an account, not a browser cookie or editable search history.
// A history-entry receipt makes reloads, retries and React remounts idempotent.
const KEYS = ['mode','q','location','country','date_posted','experience','job_type','work_mode','company','salary','salary_min','industry','category','sector','shift','license','specialty','sponsorship','location_scope','region','city'];
export function searchReceipt(query, history = window.history) {
  const key = JSON.stringify(KEYS.map(name => [name, String(query[name] || '').slice(0, 200)]));
  const previous = history.state?.fjSearchReceipt;
  if (previous?.key === key && /^[0-9a-f-]{36}$/i.test(previous.id)) return previous;
  const receipt = { key, id: crypto.randomUUID() };
  history.replaceState({ ...history.state, fjSearchReceipt: receipt }, '', window.location.href);
  return receipt;
}

export async function authorizeSearch(query, { charge = true, signal, client } = {}) {
  const db = client || (await import('../shared/supabase.js')).supabase;
  const session = await db.auth.getSession();
  if (session.error) throw new Error('Could not check your search allowance. Please try again.');
  const user = session.data?.session?.user;
  // Preserve the existing signed-out ten-result preview. Public listings are not private data.
  if (!user) return { allowed: true, plan: 'guest', result_limit: PRO.freeResults, remaining: null };
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const receipt = charge ? searchReceipt(query) : null;
  let request = db.rpc('search_allowance', { p_request_id: receipt?.id || null, p_query_key: receipt?.key || null });
  if (signal && typeof request.abortSignal === 'function') request = request.abortSignal(signal);
  const { data, error } = await request;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (error || !data || typeof data.allowed !== 'boolean' || !['free','pro'].includes(data.plan) ||
      data.result_limit !== (data.plan === 'pro' ? PRO.results : PRO.freeResults) ||
      (data.plan === 'free' && (!Number.isInteger(data.used) || data.used < 0 || data.used > PRO.freeSearches || data.remaining !== PRO.freeSearches - data.used))) {
    throw new Error('Could not check your search allowance. Please try again.');
  }
  // Shared job details and the home preview remain available after the search allowance is used.
  return { ...data, allowed: charge ? data.allowed : true, userId: user.id };
}
