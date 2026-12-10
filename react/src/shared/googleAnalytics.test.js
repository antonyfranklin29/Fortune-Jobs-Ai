import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { JSDOM } from 'jsdom';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const module = { exports: {} };
runInNewContext(readFileSync(resolve(process.cwd(), '../google-analytics.js'), 'utf8'), { module, URL, Date });
const api = module.exports;
const sourceModule = { exports: {} };
runInNewContext(readFileSync(resolve(process.cwd(), '../source-tracking.js'), 'utf8'), { module: sourceModule, URL, URLSearchParams, Date });

function setup(path = '/', options = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><button id="before">Before</button></body></html>', { url: 'https://fortunejobsai.com' + path, referrer: options.referrer || 'https://www.google.com/search?q=private' });
  const env = dom.window;
  env.FJSourceTracking = sourceModule.exports;
  Object.defineProperty(env.document, 'readyState', { value: 'complete' });
  if (options.signal) Object.defineProperty(env.navigator, options.signal, { value: options.signal === 'doNotTrack' ? '1' : true });
  if (options.choice) env.localStorage.setItem(api.KEY, JSON.stringify({ choice: options.choice, at: options.at ?? Date.now() }));
  const controller = api.create(env); controller.init();
  return { env, controller, close: () => dom.window.close() };
}
function calls(env) { return [...(env.dataLayer || [])].map(args => [...args]); }

it('makes no Google request before a visitor allows analytics; decline stays local', () => {
  const s = setup('/results.html?q=private-person&location=private-home');
  expect(s.env.document.querySelector('script[src*="googletagmanager"]')).toBeNull();
  s.env.document.querySelector('#fj-analytics-choice button').click();
  expect(s.env.dataLayer).toBeUndefined();
  expect(JSON.parse(s.env.localStorage.getItem(api.KEY)).choice).toBe('deny'); s.close();
});
it('allows exactly one sanitized page view and one existing-stream tag after consent', () => {
  const s = setup('/results.html?q=private-person&location=private-home#resume');
  s.env.document.querySelectorAll('#fj-analytics-choice button')[1].click();
  s.controller.init(); s.controller.choose('allow');
  const payload = JSON.stringify(calls(s.env));
  expect(payload).not.toMatch(/private-person|private-home|#resume/);
  expect(calls(s.env).filter(c => c[0] === 'event' && c[1] === 'page_view')).toHaveLength(1);
  expect(s.env.document.querySelectorAll('#fj-ga4-tag')).toHaveLength(1);
  expect(s.env.document.querySelector('#fj-ga4-tag').getAttribute('referrerpolicy')).toBe('no-referrer');
  expect(typeof s.env.gtag).toBe('function');
  expect(calls(s.env)[0]).toMatchObject(['set', { page_location: 'https://fortunejobsai.com/results.html', page_title: 'Fortune Jobs AI results', send_page_view: false }]);
  expect(calls(s.env).find(c => c[0] === 'config')[2]).toMatchObject({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false }); s.close();
});
it('has global safe defaults in place at the moment the SDK is requested', () => {
  const s = setup('/results.html?q=private-query#private-fragment');
  const append = s.env.document.head.appendChild.bind(s.env.document.head);
  let checked = false;
  s.env.document.head.appendChild = node => {
    if (node.id === 'fj-ga4-tag') {
      const defaults = calls(s.env).find(c => c[0] === 'set')[1];
      expect(typeof s.env.gtag).toBe('function');
      expect(defaults.send_page_view).toBe(false);
      expect(defaults.page_location).toBe('https://fortunejobsai.com/results.html');
      expect(JSON.stringify(defaults)).not.toMatch(/private-query|private-fragment/);
      checked = true;
    }
    return append(node);
  };
  s.controller.choose('allow'); expect(checked).toBe(true); s.close();
});
it.each(['globalPrivacyControl', 'doNotTrack'])('honors %s even over prior consent', signal => {
  const s = setup('/', { signal, choice: 'allow' });
  s.controller.choose('allow'); expect(s.env.dataLayer).toBeUndefined();
  expect(s.env.document.querySelectorAll('#fj-analytics-choice button')[1].disabled).toBe(true); s.close();
});
it.each(['/login.html?code=private-code', '/profile.html', '/resume-search.html', '/resume-builder.html', '/employers.html', '/email-preferences.html', '/apply.html', '/?email=private@example.com', '/#access_token=secret', '/jobs/private-person/'])('never loads on sensitive or unknown URL %s', path => {
  const s = setup(path, { choice: 'allow' });
  expect(s.env.dataLayer).toBeUndefined();
  expect(s.env.document.querySelector('#fj-analytics-choice')).toBeNull(); s.close();
});
it('measures an allowlisted SEO page without retaining a referrer path', () => {
  const s = setup('/jobs/entry-level/software-engineer/virginia/', { choice: 'allow' });
  const data = calls(s.env).find(c => c[0] === 'event')[2];
  expect(data.page_location).toBe('https://fortunejobsai.com/jobs/entry-level/software-engineer/virginia/');
  expect(data.page_referrer).toBe('https://google.com/'); s.close();
});
it('keeps allowlisted campaign values and drops arbitrary campaign text', () => {
  const s = setup('/?utm_source=linkedin&utm_medium=social&utm_campaign=private-person', { choice: 'allow', referrer: 'https://unknown.example/private' });
  const data = calls(s.env).find(c => c[0] === 'event')[2];
  expect(data.campaign_source).toBe('linkedin'); expect(data.campaign_medium).toBe('social');
  expect(data.campaign_name).toBe('(not set)'); expect(data.page_referrer).toBe(''); s.close();
});
it('expires old consent and future-dated consent', () => {
  for (const at of [Date.now() - 91 * 86400000, Date.now() + 86400000]) {
    const s = setup('/', { choice: 'allow', at }); expect(s.env.dataLayer).toBeUndefined(); s.close();
  }
});
it('labels the approved diagnostic as test traffic instead of a marketing visit', () => {
  const s = setup('/about.html?utm_source=internal_qa&utm_medium=test&utm_campaign=qa_analytics', { choice: 'allow' });
  expect(calls(s.env).find(c => c[0] === 'event')[2]).toMatchObject({ campaign_source: 'internal_qa', campaign_medium: 'test', campaign_name: 'qa_analytics' }); s.close();
});
it('withdrawal disables the loaded library and removes analytics cookies', () => {
  const s = setup('/', { choice: 'allow' }); s.env.document.cookie = '_ga=test; path=/';
  const before = calls(s.env).length; s.controller.choose('deny');
  expect(s.env['ga-disable-' + api.ID]).toBe(true);
  expect(s.env.document.cookie).not.toContain('_ga='); expect(calls(s.env)).toHaveLength(before); s.close();
});
it('storage denial never starts Google or blocks the product', () => {
  const s = setup('/'); Object.defineProperty(s.env, 'localStorage', { get() { throw new Error('blocked'); } });
  expect(() => s.controller.choose('allow')).not.toThrow(); expect(s.env.dataLayer).toBeUndefined(); s.close();
});
it('withdrawal still disables Google if storage becomes unavailable after opt-in', () => {
  const s = setup('/', { choice: 'allow' }); s.env.document.cookie = '_ga=test; path=/';
  Object.defineProperty(s.env, 'localStorage', { get() { throw new Error('blocked'); } });
  expect(() => s.controller.choose('deny')).not.toThrow();
  expect(s.env['ga-disable-' + api.ID]).toBe(true); expect(s.env.document.cookie).not.toContain('_ga='); s.close();
});
it('keeps preferences keyboard reachable and restores focus', () => {
  const s = setup('/privacy.html', { choice: 'deny' }); const button = s.env.document.querySelector('#fj-analytics-preferences'); button.focus(); button.click();
  expect(s.env.document.activeElement.textContent).toBe('Decline');
  s.env.document.querySelector('#fj-analytics-choice').dispatchEvent(new s.env.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(s.env.document.activeElement).toBe(button); s.close();
});
it('never measures local previews', () => {
  expect(api.context({ location: { href: 'http://127.0.0.1:8875/' } })).toBeNull();
});

it('shows the preferences button only on the Privacy page, never over job-search pages', () => {
  for (const path of ['/', '/results.html', '/find-jobs.html', '/jobs/software-engineer/']) {
    const s = setup(path, { choice: 'deny' });
    expect(s.env.document.querySelector('#fj-analytics-preferences')).toBeNull(); s.close();
  }
  const p = setup('/privacy.html', { choice: 'deny' });
  const button = p.env.document.querySelector('#fj-analytics-preferences');
  expect(button).not.toBeNull();
  expect(p.env.document.head.textContent).not.toMatch(/#fj-analytics-preferences\{position:fixed/); p.close();
});
