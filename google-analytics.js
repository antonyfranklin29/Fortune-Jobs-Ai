/* Optional GA4 page measurement. No Google request before an explicit choice. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.FJAnalytics) { root.FJAnalytics = api.create(root); root.FJAnalytics.init(); }
})(typeof window === 'object' ? window : null, function () {
  const ID = 'G-E4H3FE0NH9'; // Existing Fortune Jobs Ai GA4 web stream, not a GTM container.
  const KEY = 'fj_optional_analytics_v1';
  const MAX_AGE = 90 * 86400000;
  const PUBLIC = new Set(['/', '/find-jobs.html', '/results.html', '/about.html', '/contact.html', '/privacy.html', '/terms.html', '/application-tracker.html']);
  const SOURCES = new Set(['google', 'bing', 'linkedin', 'instagram', 'facebook', 'reddit', 'threads', 'youtube', 'tiktok', 'newsletter', 'career_center', 'chatgpt', 'perplexity', 'internal_qa']);
  const MEDIUMS = new Set(['organic', 'social', 'email', 'referral', 'test']);
  const CAMPAIGNS = new Set(['launch_2027', 'weekly_jobs', 'daily_jobs', 'career_centers', 'evergreen', 'qa_analytics']);
  const REFERRERS = ['google.com', 'bing.com', 'linkedin.com', 'instagram.com', 'facebook.com', 'reddit.com', 'threads.net', 'youtube.com', 'tiktok.com', 'chatgpt.com', 'perplexity.ai'];
  function privacySignal(env) { return !!env.navigator?.globalPrivacyControl || ['1', 'yes'].includes(env.navigator?.doNotTrack); }
  function context(env) {
    try {
      const url = new URL(env.location.href);
      if (url.protocol !== 'https:' || url.hostname !== 'fortunejobsai.com') return null;
      // Authentication callback links and account/tool pages never load Google.
      if ([...url.searchParams.keys()].some(k => /token|code|email|password|secret/i.test(k)) || /access_token|refresh_token|id_token/i.test(url.hash)) return null;
      const candidate = env.FJSourceTracking?.safePath(url.pathname) || url.pathname;
      const path = candidate === '/index.html' ? '/' : candidate;
      if (!PUBLIC.has(path) && !/^\/(jobs|salaries)\/(?:[a-z-]+\/)*$/.test(path)) return null;
      // The existing first-party path allowlist rejects arbitrary SEO slugs.
      if (!PUBLIC.has(path) && (!env.FJSourceTracking || path === '/other')) return null;
      let referrer = '';
      try { const host = new URL(env.document.referrer).hostname.toLowerCase(); const domain = REFERRERS.find(d => host === d || host.endsWith('.' + d)); if (domain) referrer = 'https://' + domain + '/'; } catch { /* Direct / unknown. */ }
      const value = { page_location: 'https://fortunejobsai.com' + path,
        page_title: path === '/' ? 'Fortune Jobs AI' : 'Fortune Jobs AI ' + (path.startsWith('/jobs/') ? 'jobs' : path.startsWith('/salaries/') ? 'listed pay' : path.slice(1).replace('.html', '')),
        page_referrer: referrer, send_to: ID,
        campaign_source: referrer ? new URL(referrer).hostname : '(direct)',
        campaign_medium: /google\.com|bing\.com/.test(referrer) ? 'organic' : referrer ? 'referral' : '(none)',
        campaign_name: '(not set)', campaign_id: '', campaign_term: '', campaign_content: '' };
      // Fixed campaign vocabulary only. Never forward arbitrary UTM strings.
      for (const [query, field, allowed] of [['utm_source', 'campaign_source', SOURCES], ['utm_medium', 'campaign_medium', MEDIUMS], ['utm_campaign', 'campaign_name', CAMPAIGNS]]) {
        const v = url.searchParams.get(query); if (allowed.has(v)) value[field] = v;
      }
      return value;
    } catch { return null; }
  }
  function create(env) {
    let booted = false, started = false, panel, opener, previousFocus;
    const blocked = () => privacySignal(env) || !context(env);
    function stored() { try { const v = JSON.parse(env.localStorage.getItem(KEY)); return v && ['allow', 'deny'].includes(v.choice) && v.at <= Date.now() && Date.now() - v.at < MAX_AGE ? v.choice : null; } catch { return null; } }
    function command() { env.dataLayer.push(arguments); }
    function start() {
      if (started || blocked() || stored() !== 'allow') return false;
      const data = context(env); if (!data) return false;
      started = true;
      env.dataLayer = env.dataLayer || [];
      // Use the documented global bootstrap and install sanitized defaults before
      // the SDK can initialize any automatic event. Stream-level settings can
      // take time to propagate; target-level config alone is not a privacy fence.
      env.gtag = command;
      command('set', { ...data, send_page_view: false, allow_google_signals: false,
        allow_ad_personalization_signals: false });
      command('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      command('js', new Date());
      command('config', ID, { ...data, send_page_view: false, allow_google_signals: false,
        allow_ad_personalization_signals: false, cookie_expires: 90 * 86400, cookie_update: false,
        cookie_flags: 'SameSite=Lax;Secure', ignore_referrer: !data.page_referrer });
      command('event', 'page_view', data);
      const script = env.document.createElement('script');
      script.id = 'fj-ga4-tag'; script.async = true; script.setAttribute('referrerpolicy', 'no-referrer');
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
      env.document.head.appendChild(script);
      return true;
    }
    function close() { if (panel) panel.hidden = true; previousFocus?.focus?.(); }
    function choose(choice) {
      if (!['allow', 'deny'].includes(choice)) return;
      if (choice === 'deny') {
        // Stop the already-loaded library too; withdrawal never sends a consent ping.
        env['ga-disable-' + ID] = true;
        env.document.cookie.split(';').map(x => x.trim().split('=')[0]).filter(x => /^_ga(?:_|$)/.test(x)).forEach(name => {
          for (const domain of ['', '; domain=fortunejobsai.com', '; domain=.fortunejobsai.com']) env.document.cookie = name + '=; Max-Age=0; path=/' + domain + '; SameSite=Lax; Secure';
        });
      }
      try { env.localStorage.setItem(KEY, JSON.stringify({ choice, at: Date.now() })); }
      catch {
        // Withdrawal takes effect even if the browser cannot persist a choice.
        // Remove any old opt-in when writes fail (e.g. a full storage quota).
        if (choice === 'deny') try { env.localStorage.removeItem(KEY); } catch { /* Browser storage unavailable. */ }
        close(); return;
      }
      if (choice === 'allow' && !privacySignal(env)) { env['ga-disable-' + ID] = false; start(); }
      close();
    }
    function show() {
      previousFocus = env.document.activeElement;
      panel.hidden = false;
      panel.querySelector('button').focus();
    }
    function ui() {
      if (env.document.getElementById('fj-analytics-choice')) return;
      const style = env.document.createElement('style'); style.textContent = '#fj-analytics-choice{position:fixed;bottom:58px;left:16px;right:16px;max-width:560px;padding:20px;background:#fff;color:#10243b;border:1px solid #d4a843;border-radius:12px;box-shadow:0 4px 24px #10243b33;z-index:9999;font:14px/1.5 Inter,Arial,sans-serif}#fj-analytics-choice[hidden]{display:none}#fj-analytics-choice h2{font-size:18px;margin:0 0 8px}#fj-analytics-choice p{margin:0 0 12px}#fj-analytics-choice button,#fj-analytics-preferences{font:inherit;padding:8px 12px;border:1px solid #10243b;border-radius:6px;background:#fff;color:#10243b;cursor:pointer}#fj-analytics-choice button{margin:0 8px 4px 0}#fj-analytics-preferences{display:block;margin:16px;font:12px Inter,Arial,sans-serif}#fj-analytics-choice button:focus-visible,#fj-analytics-preferences:focus-visible{outline:3px solid #174c78;outline-offset:3px}';
      // Phone tab bars reach 80px above the viewport edge (68px + 12px).
      // Keep the first-visit choice above them, including safe-area insets,
      // and let its content scroll on short or zoomed screens.
      style.textContent += '@media(max-width:768px){#fj-analytics-choice{bottom:calc(96px + env(safe-area-inset-bottom,0px));max-height:calc(100dvh - 120px - env(safe-area-inset-bottom,0px));overflow-y:auto;box-sizing:border-box}}';
      env.document.head.appendChild(style);
      panel = env.document.createElement('section'); panel.id = 'fj-analytics-choice'; panel.hidden = true;
      panel.setAttribute('role', 'region'); panel.setAttribute('aria-labelledby', 'fj-analytics-title');
      const h = env.document.createElement('h2'); h.id = 'fj-analytics-title'; h.textContent = 'Optional website analytics'; panel.appendChild(h);
      const p = env.document.createElement('p'); p.textContent = 'Allow Google Analytics cookies to measure visits and traffic sources? We do not send your resume, email or search text. Your choice does not affect job search.'; panel.appendChild(p);
      for (const [label, choice] of [['Decline', 'deny'], ['Allow analytics', 'allow']]) { const b = env.document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => choose(choice)); panel.appendChild(b); }
      const a = env.document.createElement('a'); a.href = '/privacy.html#optional-google-analytics'; a.textContent = 'Privacy details'; panel.appendChild(a);
      opener = env.document.createElement('button'); opener.type = 'button'; opener.id = 'fj-analytics-preferences'; opener.textContent = 'Analytics preferences'; opener.addEventListener('click', show);
      // The preferences button lives only on the Privacy page so it never covers
      // navigation on job pages; the first-visit choice panel still appears everywhere.
      const onPrivacy = (context(env)?.page_location || '').endsWith('/privacy.html');
      env.document.body.append(panel);
      if (onPrivacy) env.document.body.append(opener);
      if (privacySignal(env)) { panel.querySelector('p').textContent = 'Your browser privacy preference disables Google Analytics. You can continue using every job-search feature.'; panel.querySelectorAll('button')[1].disabled = true; }
      if (!stored() && !privacySignal(env)) panel.hidden = false;
      panel.addEventListener('keydown', e => { if (e.key === 'Escape') { choose('deny'); } });
    }
    function init() {
      if (booted) return; booted = true;
      // No Google tags or consent UI on private/tool/callback/unknown pages.
      if (!context(env)) return;
      const ready = () => { ui(); start(); };
      if (env.document.readyState === 'loading') env.document.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
    }
    return { init, choose, showPreferences: show };
  }
  return { ID, KEY, context, privacySignal, create };
});
