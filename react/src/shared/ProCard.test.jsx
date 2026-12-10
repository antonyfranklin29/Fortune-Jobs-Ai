import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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
});
