import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccountServicesProvider, createAccountServices } from '../services.jsx';
import { EmployerLoginPage, LoginPage } from '../AuthPage.jsx';
import { CONFIG, fakeLocation, fakeSupabase } from './fakeSupabase.js';

afterEach(() => { cleanup(); delete window.turnstile; });

function mount(Page, { href = 'https://fortunejobsai.com/login.html', user = null, google = false, auth, config = CONFIG } = {}) {
  const sb = fakeSupabase({ user, auth });
  const loc = fakeLocation(href);
  const navigated = [];
  const fetch = async () => ({ ok: true, json: async () => ({ external: { google } }) });
  const services = createAccountServices({ sb, config, location: loc, fetch, navigate: (u) => navigated.push(u) });
  render(<AccountServicesProvider services={services}><Page /></AccountServicesProvider>);
  return { sb, loc, navigated };
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Authentication email abuse protection (mock Auth only)', () => {
  const protectedConfig = { ...CONFIG, authCaptchaSiteKey: 'public-test-site-key' };
  function challenge() {
    let callbacks;
    window.turnstile = { render: vi.fn((host, opts) => { callbacks = opts; return 'widget-fixture'; }), remove: vi.fn() };
    return async () => { await waitFor(() => expect(callbacks).toBeTruthy()); return callbacks; };
  }
  it.each([
    ['signup', 'Create account', 'signUp'],
    ['signin', 'Sign in', 'signInWithPassword'],
    ['forgot', 'Send reset link', 'resetPasswordForEmail'],
  ])('requires and forwards a fresh token for %s', async (mode, button, method) => {
    const callbacks = challenge();
    const { sb } = mount(LoginPage, { href: `https://fortunejobsai.com/login.html?mode=${mode}`, config: protectedConfig });
    const api = await callbacks();
    type(mode === 'signin' ? 'Username (email)' : 'Email', 'person@example.com');
    if (mode !== 'forgot') type('Password', 'fixturePassword7');
    expect(screen.getByRole('button', { name: button }).disabled).toBe(true);
    await act(async () => { fireEvent.submit(document.querySelector('form')); });
    expect(sb.calls.some((c) => c[0] === method)).toBe(false);
    await act(async () => { api.callback('one-time-fixture-token'); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: button })); });
    const sent = sb.calls.find((c) => c[0] === method);
    expect(method === 'resetPasswordForEmail' ? sent[2].captchaToken : sent[1].options.captchaToken).toBe('one-time-fixture-token');
    expect(window.turnstile.remove).toHaveBeenCalledWith('widget-fixture');
  });
  it('invalidates expired tokens without sending an email', async () => {
    const callbacks = challenge();
    const { sb } = mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?mode=signup', config: protectedConfig });
    const api = await callbacks();
    await act(async () => { api.callback('expired-fixture'); api['expired-callback'](); });
    expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(true);
    expect(sb.calls.some((c) => c[0] === 'signUp')).toBe(false);
  });
  it('locks synchronous duplicate submissions and never auto-retries signup', async () => {
    let finish;
    const { sb } = mount(LoginPage, {
      href: 'https://fortunejobsai.com/login.html?mode=signup',
      auth: { signUp: () => new Promise((resolve) => { finish = resolve; }) },
    });
    type('Email', 'person@example.com'); type('Password', 'fixturePassword7');
    act(() => { fireEvent.submit(document.querySelector('form')); fireEvent.submit(document.querySelector('form')); });
    expect(sb.calls.filter((c) => c[0] === 'signUp')).toHaveLength(1);
    await act(async () => { finish({ data: { user: { identities: [{}] }, session: null }, error: null }); });
    expect(sb.calls.filter((c) => c[0] === 'signUp')).toHaveLength(1);
  });
  it('fails closed on challenge errors and offers a manual retry', async () => {
    const callbacks = challenge();
    const { sb } = mount(EmployerLoginPage, { config: protectedConfig });
    const api = await callbacks();
    await act(async () => { api['error-callback'](); });
    expect(screen.getByRole('button', { name: 'retry verification' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(true);
    expect(sb.calls.some((c) => c[0] === 'signInWithPassword')).toBe(false);
  });
  it('does not bypass required protection if the site key is missing', async () => {
    const { sb } = mount(LoginPage, { config: { ...CONFIG, authCaptchaRequired: true } });
    expect(screen.getByRole('button', { name: 'Sign in' }).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/verification is temporarily unavailable/);
    type('Username (email)', 'person@example.com'); type('Password', 'fixturePassword7');
    await act(async () => { fireEvent.submit(document.querySelector('form')); });
    expect(sb.calls.some((c) => c[0] === 'signInWithPassword')).toBe(false);
  });
});

describe('LoginPage', () => {
  it('shows job seeker wording and checks sign-in providers', async () => {
    mount(LoginPage, { google: true });
    expect(screen.getByText('JOB SEEKER ACCOUNT')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Employer sign in' }).getAttribute('href')).toBe('employer-login.html');
    await waitFor(() => expect(screen.getByRole('button', { name: /Continue with Google/ }).disabled).toBe(false));
  });

  it('signs in and returns only to an allowed page', async () => {
    const { sb, navigated } = mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?next=https%3A%2F%2Fevil.example%2F' });
    type('Username (email)', 'jane@example.com'); type('Password', 'secret');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); });
    expect(sb.calls).toContainEqual(['signInWithPassword', { email: 'jane@example.com', password: 'secret' }]);
    expect(navigated).toEqual(['profile.html']);
  });

  it('validates before calling Supabase', async () => {
    const { sb } = mount(LoginPage);
    type('Username (email)', 'not-an-email');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); });
    expect(screen.getByRole('alert').textContent).toBe('Please enter a valid email address.');
    expect(sb.calls.some((c) => c[0] === 'signInWithPassword')).toBe(false);
  });

  it('maps Supabase errors to friendly text', async () => {
    mount(LoginPage, { auth: { signInWithPassword: () => ({ error: { message: 'Invalid login credentials' } }) } });
    type('Username (email)', 'jane@example.com'); type('Password', 'wrong');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); });
    expect(screen.getByRole('alert').textContent).toBe('Wrong email or password.');
  });

  it('sign-up confirmation links return through login.html with a safe next', async () => {
    const { sb } = mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?mode=signup&next=results.html%3Fq%3Ddata' });
    type('Full name', 'Jane'); type('Email', 'jane@example.com'); type('Password', 'longenough');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create account' })); });
    // Letters only is rejected before anything is sent (matches the Supabase rule).
    expect(screen.getByRole('alert').textContent).toBe('Use at least 8 characters, with letters and numbers.');
    expect(sb.calls.some((c) => c[0] === 'signUp')).toBe(false);
    type('Password', 'longenough7');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create account' })); });
    const call = sb.calls.find((c) => c[0] === 'signUp')[1];
    expect(call.options.emailRedirectTo).toBe('https://fortunejobsai.com/login.html?next=' + encodeURIComponent('results.html?q=data'));
    expect(call.options.data).toEqual({ full_name: 'Jane' });
    expect(screen.getByRole('alert').textContent).toMatch(/confirmation link to jane@example.com/);
  });

  it('redirects a signed-in visitor, but not on a password reset link', async () => {
    const a = mount(LoginPage, { user: { id: 'u1', email: 'a@x.com' } });
    await waitFor(() => expect(a.loc.replaced).toEqual(['profile.html']));
    cleanup();
    const b = mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?mode=reset', user: { id: 'u1' } });
    await act(async () => {});
    expect(b.loc.replaced).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeTruthy();
  });

  it('switches to the reset form on PASSWORD_RECOVERY', async () => {
    const { sb } = mount(LoginPage);
    await act(async () => { sb.emit('PASSWORD_RECOVERY'); });
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeTruthy();
  });

  it('explains an email link opened in a different browser (no PKCE verifier here)', async () => {
    mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?code=abc&next=profile.html' });
    await act(async () => {});
    expect(document.body.textContent).toMatch(/you're all set\. Please sign in below/);
  });

  it('explains a reset link opened in a different browser', async () => {
    mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?mode=reset&code=abc' });
    await act(async () => {});
    expect(screen.getByRole('alert').textContent).toMatch(/only works in the browser where you asked for it/);
    expect(screen.getByRole('button', { name: /reset link/i })).toBeTruthy();
  });

  it('shows the callback error and stays put', async () => {
    const { loc } = mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?error_code=otp_expired', user: { id: 'u1' } });
    await act(async () => {});
    expect(screen.getByRole('alert').textContent).toMatch(/expired or was already used/);
    expect(loc.replaced).toEqual([]);
  });
});

describe('EmployerLoginPage', () => {
  it('uses employer wording and always returns to the workspace', async () => {
    const { navigated } = mount(EmployerLoginPage, { href: 'https://fortunejobsai.com/employer-login.html?next=profile.html' });
    expect(screen.getByText('EMPLOYER ACCOUNT')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome back, employers' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Job seeker sign in' }).getAttribute('href')).toBe('login.html');
    type('Username (email)', 'hr@company.com'); type('Password', 'secret');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); });
    expect(navigated).toEqual(['employers.html']);
  });

  it('password reset keeps the employer destination', async () => {
    const { sb } = mount(EmployerLoginPage, { href: 'https://fortunejobsai.com/employer-login.html?mode=forgot' });
    type('Email', 'hr@company.com');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send reset link' })); });
    expect(sb.calls.find((c) => c[0] === 'resetPasswordForEmail')[2]).toEqual({ redirectTo: 'https://fortunejobsai.com/login.html?mode=reset&next=employers.html' });
  });

  it('login.html with an employer next keeps employer context', () => {
    mount(LoginPage, { href: 'https://fortunejobsai.com/login.html?next=employers.html' });
    expect(screen.getByText('EMPLOYER ACCOUNT')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Your next hire starts here.' })).toBeTruthy();
  });
});
