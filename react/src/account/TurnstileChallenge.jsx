import { useEffect, useRef, useState } from 'react';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    const timer = setTimeout(() => fail(), 15000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error('Verification could not load'));
    }
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    document.head.appendChild(script);
  });
  return loading;
}

// Supabase must enforce the matching secret server-side. A browser widget alone
// cannot protect its public authentication endpoints from direct requests.
export function TurnstileChallenge({ siteKey, onToken }) {
  const host = useRef(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true, widget, api;
    onToken('');
    setError(false);
    const fail = () => { if (active) { onToken(''); setError(true); } };
    loadTurnstile().then((loaded) => {
      if (!active) return;
      api = loaded;
      widget = api.render(host.current, {
        sitekey: siteKey, theme: 'light', size: 'flexible',
        callback: (token) => { if (active) { setError(false); onToken(token); } },
        'expired-callback': () => { if (active) onToken(''); },
        'timeout-callback': fail,
        'error-callback': fail,
      });
    }).catch(fail);
    return () => { active = false; if (widget !== undefined) api.remove(widget); };
  }, [siteKey, onToken, attempt]);
  return <div className="auth-verification">
    <p className="fine">Complete the security check to continue.</p>
    <div ref={host} aria-label="Security verification" />
    {error && <p role="alert">Security verification could not load. Check your connection, then <button type="button" className="link-btn" onClick={() => setAttempt((n) => n + 1)}>retry verification</button>.</p>}
  </div>;
}
