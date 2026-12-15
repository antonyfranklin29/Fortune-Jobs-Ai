import React, { useEffect, useRef } from 'react';
import './brand.css';
import { ProCard } from './ProCard.jsx';

/** Shown only after the server declines a new search, never on the tenth result. */
export function SearchLimitDialog({ open, onDismiss, returnFocusRef, subscription, allowance }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Native dialog supplies the focus trap and makes the background inert.
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector('button')?.focus();
    return () => {
      if (dialog.open && dialog.close) dialog.close();
      else dialog.removeAttribute('open');
      document.body.style.overflow = previousOverflow;
      returnFocusRef?.current?.focus();
    };
  }, [open, returnFocusRef]);
  return <dialog ref={ref} className="search-limit-dialog" aria-labelledby="search-upgrade-title" aria-describedby="search-upgrade-message"
    onCancel={event => { event.preventDefault(); onDismiss(); }}>
    <div className="search-limit-dialog-tools"><button type="button" aria-label="Close plan comparison" onClick={onDismiss}>✕</button></div>
    <h2 id="search-upgrade-title">Keep your search moving</h2>
    <p id="search-upgrade-message">We hope <span className="search-upgrade-brand">Fortune Jobs <span className="brand-ai">AI</span></span>’s features and job results have helped you explore your next step. You’ve used your 10 Free searches. When you’re ready, choose Pro for <strong>unlimited searches</strong>. Keep it <strong>unstoppable</strong>.</p>
    {open && <ProCard subscription={subscription} allowance={allowance} signedIn />}
    <button type="button" className="search-limit-not-now" onClick={onDismiss}>Not now</button>
  </dialog>;
}
