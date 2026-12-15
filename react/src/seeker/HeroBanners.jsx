import React, { useEffect, useRef, useState } from 'react';
import './hero-banners.css';

const slides = [
  { label: 'Find your next role', first: 'Less scrolling.', second: 'More possibility.', description: 'Explore U.S. jobs by role and location.', action: 'Find your next role →', href: '/jobs/', style: 'search' },
  { label: 'Resume tools', first: 'Your resume.', second: 'A clearer story.', description: 'Check ATS readiness. Understand your job match.', action: 'Explore resume tools →', href: './resume-search.html', style: 'resume' },
  { label: 'Application tracker', first: 'Every next step.', second: 'One clear view.', description: 'Keep your shortlist and next steps together.', action: 'Organize your search →', href: './application-tracker.html', style: 'tracker' },
];

function Illustration({ kind }) {
  if (kind === 'search') return <div className="hero-banner-art hero-banner-search" aria-hidden="true"><div className="hero-mini-search">⌕ &nbsp; Find your fit</div>{['Technology', 'Healthcare', 'Business'].map(text => <span className="hero-mini-chip" key={text}>{text}</span>)}</div>;
  if (kind === 'resume') return <div className="hero-banner-art hero-banner-paper" aria-hidden="true"><div className="hero-paper-title">YOUR RESUME <span>✧</span></div>{[65, 100, 83, 100].map((width, i) => <div className="hero-paper-line" style={{ width: `${width}%` }} key={i} />)}<span className="hero-paper-check">✓ Skills</span><span className="hero-paper-check">✓ Experience</span></div>;
  return <div className="hero-banner-art hero-banner-tracker" aria-hidden="true">{['Saved', 'Applied', 'Interview'].map(text => <span className="hero-stage" key={text}><i />{text}</span>)}</div>;
}

export function HeroBanners() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef(null);
  const start = useRef(null);
  const restart = useRef(() => {});
  const keyboard = useRef(true);

  useEffect(() => {
    const element = root.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let timer, touching = false, visible = true;
    function schedule() {
      clearTimeout(timer);
      if (paused || document.hidden || reduced?.matches || !visible) return;
      timer = setTimeout(() => {
        // Pointer clicks resume after five idle seconds; keyboard readers keep their place.
        if (!touching && !(keyboard.current && element.contains(document.activeElement))) setIndex(current => (current + 1) % slides.length);
        schedule();
      }, 5000);
    }
    function down() { keyboard.current = false; touching = true; clearTimeout(timer); }
    function up() { touching = false; schedule(); }
    function key() { keyboard.current = true; schedule(); }
    restart.current = schedule;
    document.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointerup', up, { passive: true });
    document.addEventListener('pointercancel', up, { passive: true });
    document.addEventListener('keydown', key);
    document.addEventListener('input', schedule);
    document.addEventListener('focusout', schedule);
    document.addEventListener('visibilitychange', schedule);
    reduced?.addEventListener('change', schedule);
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? false; schedule(); }) : null;
    observer?.observe(element);
    schedule();
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.removeEventListener('keydown', key);
      document.removeEventListener('input', schedule);
      document.removeEventListener('focusout', schedule);
      document.removeEventListener('visibilitychange', schedule);
      reduced?.removeEventListener('change', schedule);
      restart.current = () => {};
    };
  }, [paused]);

  function select(next) { setIndex(current => ((typeof next === 'function' ? next(current) : next) + slides.length) % slides.length); restart.current(); }
  function swipe(event) {
    const origin = start.current;
    if (origin) {
      const dx = event.clientX - origin.x, dy = event.clientY - origin.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) select(current => current + (dx < 0 ? 1 : -1));
    }
    start.current = null;
  }
  return <div className="home-banner-intro" ref={root}>
    <p className="dashboard-eyebrow">Make your next move.</p>
    <h1 className="dashboard-title-keyword">Free AI job search and ATS resume score</h1>
    <section className="hero-banner-carousel" aria-label="Explore Fortune Jobs AI" aria-roledescription="carousel">
      <div className="hero-banner-window" onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }} onPointerUp={swipe} onPointerCancel={() => { start.current = null; }}>
        {slides.map((slide, i) => <article className={`hero-banner-slide hero-banner-${slide.style}-slide`} key={slide.style} hidden={index !== i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}: ${slide.label}`}>
          <p className="hero-banner-label">{slide.label}</p>
          <h2>{slide.first}<br /><em>{slide.second}</em></h2>
          <p className="hero-banner-description">{slide.description}</p>
          <a className="hero-banner-link" href={slide.href}>{slide.action}</a>
          <Illustration kind={slide.style} />
        </article>)}
      </div>
      <div className="hero-banner-controls" onKeyDown={event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); select(current => current + (event.key === 'ArrowRight' ? 1 : -1)); } }}>
        <button type="button" className="hero-banner-arrow" aria-label="Previous banner" onClick={() => select(current => current - 1)}>‹</button>
        <div className="hero-banner-dots">{slides.map((slide, i) => <button type="button" className="hero-banner-dot" aria-label={`Show ${slide.label.toLowerCase()} banner`} aria-pressed={index === i} onClick={() => select(i)} key={slide.style} />)}</div>
        <button type="button" className="hero-banner-motion" aria-label={paused ? 'Resume automatic banners' : 'Pause automatic banners'} aria-pressed={paused} onClick={() => setPaused(value => !value)}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="hero-banner-arrow" aria-label="Next banner" onClick={() => select(current => current + 1)}>›</button>
      </div>
    </section>
  </div>;
}
