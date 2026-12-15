import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import { ProCard, SubscriptionSection } from './ProCard.jsx';
import { isActive } from './billing.js';

const active = { status: 'active', current_period_end: new Date(Date.now() + 86400000 * 20).toISOString(), cancel_at_period_end: false };

describe('Pro', () => {
  afterEach(cleanup);
  beforeEach(() => sessionStorage.clear());
  it('is active only while Stripe says so and the period has not ended', () => {
    expect(isActive(active)).toBe(true);
    expect(isActive({ ...active, status: 'past_due' })).toBe(false);
    expect(isActive({ ...active, current_period_end: new Date(Date.now() - 1000).toISOString() })).toBe(false);
    expect(isActive(null)).toBe(false);
  });
  it('Pro is open: everyone sees Subscribe, not "Coming soon"', () => {
    render(<ProCard subscription={null} />);
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Subscribe to Pro' }).length).toBeGreaterThan(0);
  });
  it('shows the renewal and refund terms next to Subscribe', () => {
    render(<ProCard subscription={null} />);
    expect(screen.getAllByText(/Renews monthly at \$9\.99 until you cancel/).length).toBeGreaterThan(0);
  });
  it('compares two plans with a lifetime Free search allowance and daily AI limits', () => {
    render(<ProCard subscription={null} allowance={{plan:'free',remaining:4}} signedIn />);
    const table=screen.getByRole('table');
    expect(table.textContent).toContain('10total · no reset');
    expect(table.textContent).toContain('Unlimited');
    expect(table.textContent).toContain('$9.99');
    expect(table.textContent).not.toContain('10×');
    expect(screen.getByText(/4 of 10 Free searches remaining/)).toBeTruthy();
    expect(screen.getByRole('button',{name:'Continue free'}).disabled).toBe(false);
  });
  it('shows the exhausted balance without taking away saved jobs or the tracker', () => {
    render(<ProCard subscription={null} allowance={{plan:'free',remaining:0}} signedIn />);
    expect(screen.getByRole('button',{name:'Free limit reached'}).disabled).toBe(true);
    expect(screen.getByRole('button',{name:'Subscribe to Pro'}).disabled).toBe(false);
    expect(screen.getByText('Application tracker')).toBeTruthy();
  });
  it('uses the authoritative allowance plan if the separate subscription read is unavailable', () => {
    render(<ProCard subscription={null} allowance={{plan:'pro',remaining:null}} signedIn />);
    expect(screen.getByText('Active ✓')).toBeTruthy();
    expect(screen.queryByRole('button',{name:'Subscribe to Pro'})).toBeNull();
  });
  it('tells members they have Pro and when it renews', () => {
    render(<><ProCard subscription={active} /><SubscriptionSection subscription={active} /></>);
    expect(screen.getByText('Active ✓')).toBeTruthy();
    expect(screen.getByText(/Renews on/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Manage or cancel' })).toBeTruthy();
  });
  it('defaults to monthly and explains the upfront yearly payment after selecting yearly', () => {
    render(<ProCard subscription={null} />);
    expect(screen.getByRole('radio', {name:'Monthly'}).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', {name:'Yearly · Save 17%'}));
    expect(screen.getByRole('table').textContent).toContain('$99');
    expect(screen.getByText(/Billed \$99 upfront/).textContent).toContain('$8.25/month');
    expect(screen.getByText(/Renews yearly at \$99/).textContent).toContain('Charged $99 upfront each year');
  });
  it('offers a trial only when the server explicitly says eligible', () => {
    const {rerender}=render(<ProCard subscription={{plan:'free',trial_eligible:true}} signedIn />);
    expect(screen.getByRole('button',{name:'Start 15-day free trial'})).toBeTruthy();
    expect(screen.getByText(/Card required through Stripe/)).toBeTruthy();
    rerender(<ProCard subscription={null} signedIn />);
    expect(screen.queryByRole('button',{name:'Start 15-day free trial'})).toBeNull();
  });
  it('shows a trial deadline, automatic first charge and a Stripe cancellation button', () => {
    render(<SubscriptionSection subscription={{status:'trialing',source:'stripe',plan:'trial',current_period_end:active.current_period_end}} />);
    expect(screen.getByRole('status').textContent).toContain('Cancel before then');
    expect(screen.getByRole('status').textContent).toContain('$9.99 will be charged monthly');
    expect(screen.getByRole('button',{name:'Manage or cancel'})).toBeTruthy();
  });
  it('never treats a trial with a missing or expired deadline as Pro', () => {
    expect(isActive({status:'trialing',source:'stripe'})).toBe(false);
    expect(isActive({status:'trialing',source:'stripe',current_period_end:'2000-01-01'})).toBe(false);
  });
  it('confirms a Stripe trial without claiming a paid payment was received', () => {
    render(<SubscriptionSection welcome subscription={{status:'trialing',source:'stripe',plan:'trial',current_period_end:active.current_period_end}} />);
    expect(screen.getByText(/Your 15-day Pro trial is ready/)).toBeTruthy();
    expect(screen.queryByText(/Welcome to Pro!/)).toBeNull();
  });
  it('shows the yearly renewal or paid-through cancellation date for annual members', () => {
    render(<SubscriptionSection subscription={{...active,billing_interval:'year',cancel_at_period_end:true}} />);
    expect(screen.getByText(/\$99\/year/).textContent).toContain('Ends on');
  });
});
