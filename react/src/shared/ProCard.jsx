import React, { useState } from 'react';
import { PRO, goToBilling, isActive, proVisible } from './billing.js';
import '../styles/plans.css';

/** The Pro offer under search results, or a short "You're Pro" note for members. */
export function ProCard({ subscription, allowance, signedIn = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pro = allowance && allowance.plan !== 'guest' ? allowance.plan === 'pro' : isActive(subscription);
  async function subscribe() { setBusy(true); setError(''); const e = await goToBilling('checkout'); if (e) { setError(e); setBusy(false); } }
  if (pro) return <section className="dashboard-upgrade dashboard-upgrade-pro" aria-label="Fortune Jobs AI Pro">
    <div className="dashboard-upgrade-top"><span>Fortune Jobs AI Pro</span><span>Active ✓</span></div>
    <p>Unlimited searches, {PRO.resultsLabel} results per search and {PRO.aiPerDay} AI Coach actions a day.</p>
    <a href="./profile.html#subscription">Manage subscription →</a>
  </section>;
  const open = proVisible();
  const exhausted = allowance?.plan === 'free' && allowance.remaining === 0;
  return <section className="plan-comparison" aria-labelledby="dashboard-upgrade-title" id="plans">
    <h3 id="dashboard-upgrade-title">Choose your plan</h3>
    <p className="plan-intro">Start free. Choose Pro for more room to explore.</p>
    <div className="plan-table-wrap"><table>
      <caption className="plan-sr-only">Compare Fortune Jobs AI Free and Pro plans</caption>
      <colgroup><col /><col /><col className="plan-pro-column" /></colgroup>
      <thead><tr><td>What’s included</td><th scope="col">Free<strong>$0</strong><small>Free plan</small></th><th scope="col">Pro<strong>{PRO.price}</strong><small>/ month</small></th></tr></thead>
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
    {allowance?.plan === 'free' && <p className="plan-balance" role="status">{allowance.remaining} of {PRO.freeSearches} Free searches remaining. This allowance does not reset.</p>}
    <p className="plan-note">Free accounts get {PRO.freeSearches} searches total, not per day or month. Up to {PRO.freeResults} results per search. Viewing or saving a job does not use a search.</p>
    {open ? <>
    <p className="pro-fine">Renews monthly at {PRO.price} until you cancel. Cancel anytime from your profile; Pro stays on until the end of the month you paid for. Full refund within 7 days of your first payment. Payments are handled by Stripe. <a href="./terms.html#refunds">Refund policy</a> · <a href="./terms.html#pro">Terms</a></p></> : <p className="pro-fine">Pro is launching soon.</p>}
    {error && <p className="ai-error" role="alert">{error}</p>}
  </section>;
}

/** Subscription status and controls for the profile page. */
export function SubscriptionSection({ subscription, welcome = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pro = isActive(subscription);
  async function go(action) { setBusy(true); setError(''); const e = await goToBilling(action); if (e) { setError(e); setBusy(false); } }
  const until = subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return <section className="profile-subscription" id="subscription" aria-labelledby="subscription-title">
    <h2 id="subscription-title">Subscription</h2>
    {welcome && pro && <p className="pro-welcome" role="status">Welcome to Pro! Your extra results and AI actions are on.</p>}
    {welcome && !pro && <p className="pro-welcome" role="status">Thanks! Your payment is being confirmed. This page will show Pro within a minute; refresh if it doesn’t.</p>}
    {pro ? <>
      <p><strong>Fortune Jobs AI Pro</strong> · {PRO.price}/month · {subscription.cancel_at_period_end ? `Ends on ${until}` : `Renews on ${until}`}</p>
      <p>Unlimited searches, {PRO.resultsLabel} results per search and {PRO.aiPerDay} AI Coach actions a day.</p>
      <button type="button" onClick={() => go('portal')} disabled={busy}>{busy ? 'Opening…' : 'Manage or cancel'}</button>
    </> : !proVisible() && !subscription?.stripe_subscription_id && subscription?.status !== 'past_due' ? <p>You’re on the free plan: {PRO.freeSearches} searches total (no reset), {PRO.freeResults} results per search and {PRO.freeAiPerDay} AI Coach actions a day. Pro is launching soon.</p> : <>
      <p>You’re on the free plan: {PRO.freeSearches} searches total (no reset), {PRO.freeResults} results per search and {PRO.freeAiPerDay} AI Coach actions a day.</p>
      {subscription?.status === 'past_due' && <p className="ai-error">Your last Pro payment didn’t go through. Update your card to keep Pro.</p>}
      <button type="button" onClick={() => go(subscription?.status === 'past_due' ? 'portal' : 'checkout')} disabled={busy}>{busy ? 'Opening…' : subscription?.status === 'past_due' ? 'Update card' : `Get Pro for ${PRO.price}/month`}</button>
    </>}
    {error && <p className="ai-error" role="alert">{error}</p>}
  </section>;
}
