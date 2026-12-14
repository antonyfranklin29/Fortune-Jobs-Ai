import React, { useId, useState } from 'react';
import { PRO, PRO_PLANS, goToBilling, isActive, proVisible, startProTrial } from './billing.js';
import '../styles/plans.css';

/** The Pro offer under search results, or a short "You're Pro" note for members. */
export function ProCard({ subscription, allowance, signedIn = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [interval, setInterval] = useState('monthly');
  const cycleId = useId();
  const selected = PRO_PLANS[interval];
  const trial = subscription?.source === 'trial' && isActive(subscription);
  const pro = allowance && allowance.plan !== 'guest' ? allowance.plan === 'pro' : isActive(subscription);
  async function subscribe() { setBusy(true); setError(''); const e = await goToBilling('checkout', { extra: { interval } }); if (e) { setError(e); setBusy(false); } }
  async function startTrial() { setBusy(true); setError(''); try { await startProTrial(); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  if (pro && !trial) return <section className="dashboard-upgrade dashboard-upgrade-pro" aria-label="Fortune Jobs AI Pro">
    <div className="dashboard-upgrade-top"><span>Fortune Jobs AI Pro</span><span>Active ✓</span></div>
    <p>Unlimited searches, {PRO.resultsLabel} results per search and {PRO.aiPerDay} AI Coach actions a day.</p>
    <a href="./profile.html#subscription">Manage subscription →</a>
  </section>;
  const open = proVisible();
  const exhausted = allowance?.plan === 'free' && allowance.remaining === 0;
  return <section className="plan-comparison" aria-labelledby="dashboard-upgrade-title" id="plans">
    <h3 id="dashboard-upgrade-title">Choose your plan</h3>
    {trial && <p className="plan-trial-status" role="status"><strong>Your 15-day Pro trial is active.</strong> Ends {new Date(subscription.current_period_end).toLocaleString('en-US')}. No automatic charge. Buying a plan starts paid billing today.</p>}
    <p className="plan-intro">Start free. Choose Pro for more room to explore.</p>
    <fieldset className="plan-cycle"><legend>Pro billing</legend>{Object.keys(PRO_PLANS).map(key => <label key={key}><input type="radio" name={`pro-billing-cycle-${cycleId}`} value={key} checked={interval === key} onChange={() => setInterval(key)} />{key === 'monthly' ? 'Monthly' : 'Yearly · Save 17%'}</label>)}</fieldset>
    <p className="plan-note">{selected.detail}. Same Pro features on either plan.</p>
    <div className="plan-table-wrap"><table>
      <caption className="plan-sr-only">Compare Fortune Jobs AI Free and Pro plans</caption>
      <colgroup><col /><col /><col className="plan-pro-column" /></colgroup>
      <thead><tr><td>What’s included</td><th scope="col">Free<strong>$0</strong><small>Free plan</small></th><th scope="col">Pro<strong>{selected.price}</strong><small>/ {selected.period}</small></th></tr></thead>
      <tbody>
        <tr><th scope="row">Searches</th><td><strong>{PRO.freeSearches}</strong><small>total · no reset</small></td><td><strong>Unlimited</strong></td></tr>
        <tr><th scope="row">Results per search</th><td>{PRO.freeResults}</td><td>{PRO.resultsLabel}</td></tr>
        <tr><th scope="row">AI Coach actions per day</th><td>{PRO.freeAiPerDay}</td><td>{PRO.aiPerDay}</td></tr>
        <tr><th scope="row">ATS resume score</th><td><span aria-label="Included">✓</span></td><td><span aria-label="Included">✓</span></td></tr>
        <tr><th scope="row">Application tracker</th><td><span aria-label="Included">✓</span></td><td><span aria-label="Included">✓</span></td></tr>
      </tbody>
    </table><div className="plan-actions">
      {signedIn ? <button className="plan-free-action" type="button" disabled={exhausted} onClick={() => document.getElementById('jobSearchInput')?.focus()}>{exhausted ? 'Free limit reached' : 'Continue free'}</button> : <a className="plan-free-action" href={'./login.html?mode=signup&next='+encodeURIComponent('results.html'+window.location.search)}>Create free account</a>}
      {open ? <button type="button" className="pro-subscribe" onClick={subscribe} disabled={busy}>{busy ? 'Opening secure checkout…' : 'Subscribe to Pro'}</button> : <span className="plan-coming">Pro coming soon</span>}
    </div></div>
    {open && !trial && subscription?.trial_eligible && <div className="plan-trial-offer"><button type="button" className="pro-subscribe" disabled={busy} onClick={startTrial}>Start 15-day free trial</button><p>No card needed. No automatic charge. One trial per eligible verified email. Your remaining Free searches and saved jobs stay yours when it ends.</p></div>}
    {!trial && subscription?.trial_used && subscription?.trial_ends_at && <p className="plan-note">Your Pro trial has ended. Saved jobs and your tracker are still available.</p>}
    {allowance?.plan === 'free' && <p className="plan-balance" role="status">{allowance.remaining} of {PRO.freeSearches} Free searches remaining. This allowance does not reset.</p>}
    <p className="plan-note">Free accounts get {PRO.freeSearches} searches total, not per day or month. Up to {PRO.freeResults} results per search. Viewing or saving a job does not use a search.</p>
    {open ? <>
    <p className="pro-fine">Renews {selected.renewal} at {selected.price} until you cancel. {interval === 'yearly' && 'Charged $99 upfront each year. '}Cancel anytime from your profile; Pro stays on until the end of your paid billing period. Full refund within 7 days of your first payment. Payments are handled by Stripe. <a href="./terms.html#refunds">Refund policy</a> · <a href="./terms.html#pro">Terms</a></p></> : <p className="pro-fine">Pro is launching soon.</p>}
    {error && <p className="ai-error" role="alert">{error}</p>}
  </section>;
}

/** Subscription status and controls for the profile page. */
export function SubscriptionSection({ subscription, welcome = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pro = isActive(subscription);
  const trial = subscription?.source === 'trial' && pro;
  const selected = subscription?.billing_interval === 'year' ? PRO_PLANS.yearly : PRO_PLANS.monthly;
  async function go(action) { setBusy(true); setError(''); const e = await goToBilling(action); if (e) { setError(e); setBusy(false); } }
  const until = subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return <section className="profile-subscription" id="subscription" aria-labelledby="subscription-title">
    <h2 id="subscription-title">Subscription</h2>
    {welcome && pro && !trial && <p className="pro-welcome" role="status">Welcome to Pro! Your extra results and AI actions are on.</p>}
    {welcome && (!pro || trial) && <p className="pro-welcome" role="status">Thanks! Your payment is being confirmed. This page will show Pro within a minute; refresh if it doesn’t.</p>}
    {trial ? <ProCard subscription={subscription} signedIn /> : pro ? <>
      <p><strong>Fortune Jobs AI Pro</strong> · {selected.price}/{selected.period} · {subscription.cancel_at_period_end ? `Ends on ${until}` : `Renews on ${until}`}</p>
      <p>Unlimited searches, {PRO.resultsLabel} results per search and {PRO.aiPerDay} AI Coach actions a day.</p>
      <button type="button" onClick={() => go('portal')} disabled={busy}>{busy ? 'Opening…' : 'Manage or cancel'}</button>
    </> : !proVisible() && !subscription?.stripe_subscription_id && subscription?.status !== 'past_due' ? <p>You’re on the free plan: {PRO.freeSearches} searches total (no reset), {PRO.freeResults} results per search and {PRO.freeAiPerDay} AI Coach actions a day. Pro is launching soon.</p> : <>
      <p>You’re on the free plan: {PRO.freeSearches} searches total (no reset), {PRO.freeResults} results per search and {PRO.freeAiPerDay} AI Coach actions a day.</p>
      {subscription?.status === 'past_due' && <p className="ai-error">Your last Pro payment didn’t go through. Update your card to keep Pro.</p>}
      {subscription?.status === 'past_due' ? <button type="button" onClick={() => go('portal')} disabled={busy}>{busy ? 'Opening…' : 'Update card'}</button> : <ProCard subscription={subscription} signedIn />}
    </>}
    {error && <p className="ai-error" role="alert">{error}</p>}
  </section>;
}
