// New OAuth/email callbacks must exchange a code bound to this browser's verifier.
// Existing stored sessions can still refresh; implicit token fragments cannot sign
// a different browser into an account. Keep the legacy auth.js policy equivalent.
export const AUTH_OPTIONS = Object.freeze({
  flowType: 'pkce',
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
});
