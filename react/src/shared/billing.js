// Fortune Jobs AI Pro: reads the person's subscription and opens Stripe Checkout or the Stripe portal.
import { aiSession } from './ai.js';

// Pro is open to everyone only once real payments are switched on. Until then the Subscribe button
// shows for testers who open any results page with ?pro_test=1 (remembered for the tab).
export const PRO_OPEN = true;
export function proVisible(search = typeof window !== 'undefined' ? window.location.search : '') {
  if (PRO_OPEN) return true;
  try {
    if (new URLSearchParams(search).get('pro_test') === '1') sessionStorage.setItem('fj_pro_test', '1');
    return sessionStorage.getItem('fj_pro_test') === '1';
  } catch { return false; }
}

export const PRO = { price: '$9.99', results: 100, resultsLabel: '50+', aiPerDay: 50, freeResults: 10, freeSearches: 10, freeAiPerDay: 25 };
export const PRO_PLANS = {
  monthly: { price: '$9.99', period: 'month', renewal: 'monthly', detail: 'Billed $9.99 monthly' },
  yearly: { price: '$99', period: 'year', renewal: 'yearly', detail: 'Billed $99 upfront · $8.25/month equivalent · Save 17%' },
};

/** True while Stripe says the subscription is active (or trialing) and the paid period hasn't ended. */
export function isActive(row, now = Date.now()) {
  if (row?.source === 'trial') return row.status === 'local_trial' && Number.isFinite(Date.parse(row.current_period_end)) && Date.parse(row.current_period_end) > now;
  return !!row && ['active', 'trialing'].includes(row.status) && (!row.current_period_end || Date.parse(row.current_period_end) > now);
}

export async function readProAccess(sb, user) {
  try {
    const res = await sb.rpc('my_pro_access');
    if (!res.error && ['free','trial','pro'].includes(res.data?.plan)) return res.data;
    // Rolling deployment compatibility: paid subscriptions remain readable before the migration.
    const old = await sb.from('subscriptions').select('status,current_period_end,cancel_at_period_end').eq('user_id', user.id).maybeSingle();
    return old.error ? null : old.data;
  } catch { return null; }
}

export async function startProTrial() {
  const { supabase } = await import('./supabase.js');
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session?.user) {
    window.location.href = './login.html?next=profile.html%23subscription';
    return null;
  }
  const { data, error } = await supabase.rpc('start_pro_trial');
  if (error) throw new Error(error.message || 'Could not start your trial. Please try again.');
  if (data?.plan !== 'trial') throw new Error('Your trial could not be confirmed. Please refresh your profile.');
  // Reload from the server: results, allowance and AI must agree; never set a client-only Pro flag.
  window.location.href = './profile.html#subscription';
  return data;
}

/** The signed-in person's subscription row, or null (signed out, never subscribed, or unavailable). */
export async function mySubscription() {
  try {
    const { supabase } = await import('./supabase.js');
    // The stored session is enough to pick the row; row-level security still checks the token on the server.
    const { data } = await supabase.auth.getSession();
    const user = data?.session?.user;
    if (!user) return null;
    return await readProAccess(supabase, user);
  } catch { return null; }
}

/** Sends the person to Stripe. Resolves to an error message when that isn't possible. */
export async function goToBilling(action, { fetchImpl = (...a) => window.fetch(...a), go = (u) => { window.location.href = u; }, extra = {} } = {}) {
  const s = await aiSession();
  if (!s) { go(`./login.html?next=${encodeURIComponent(window.location.pathname.replace(/^\//, '') + window.location.search)}`); return null; }
  const { url, key } = window.FJ_CONFIG || {};
  try {
    const r = await fetchImpl(`${url}/functions/v1/billing`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...extra, action }), signal: AbortSignal.timeout(20000) });
    const data = await r.json().catch(() => ({}));
    if (r.ok && /^https:\/\/(checkout|billing)\.stripe\.com\//.test(data.url || '')) { go(data.url); return null; }
    return data.error || 'Payments are unavailable right now. Please try again in a minute.';
  } catch { return 'Could not reach payments. Check your connection and try again.'; }
}
