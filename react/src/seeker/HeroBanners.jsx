import React, { useEffect, useRef, useState } from 'react';
import './hero-banners.css';
import firstMobile from './banner-art/approved-01-mobile.webp';

import { HERO_SLIDES as slides } from './heroSlides.js';
import { GoldAI } from './HeroBannerArt.jsx';

export function HeroBanners({ mobileArtwork = false }) {
  const [index, setIndex] = useState(0);
  const root = useRef(null);
  const start = useRef(null);
  const restart = useRef(() => {});
  const keyboard = useRef(true);

  useEffect(() => {
    const element = root.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let timer, touching = false, visible = true, hovering = false;
    function schedule() {
      clearTimeout(timer);
      if (hovering || document.hidden || reduced?.matches || !visible) return;
      timer = setTimeout(() => {
        // Pointer clicks resume after three idle seconds; keyboard readers keep their place.
        if (!touching && document.activeElement !== element.querySelector('select') && !(keyboard.current && element.contains(document.activeElement))) setIndex(current => (current + 1) % slides.length);
        schedule();
      }, 3000);
    }
    function down() { keyboard.current = false; touching = true; clearTimeout(timer); }
    function up() { touching = false; schedule(); }
    function key() { keyboard.current = true; schedule(); }
    function enter(event) { if (event.pointerType === 'mouse') { hovering = true; clearTimeout(timer); } }
    function leave() { hovering = false; schedule(); }
    element.addEventListener('pointerenter', enter);
    element.addEventListener('pointerleave', leave);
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
      element.removeEventListener('pointerenter', enter);
      element.removeEventListener('pointerleave', leave);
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
  }, []);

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
    <h1 className="dashboard-title-keyword">Free <GoldAI text="AI" /> job search and ATS resume score</h1>
    <section className="hero-banner-carousel" aria-label="Explore Fortune Jobs AI" aria-roledescription="carousel">
      <div className="hero-banner-window" onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }} onPointerUp={swipe} onPointerCancel={() => { start.current = null; }}>
        {slides.map((slide, i) => <article className={`hero-banner-slide hero-banner-${slide.style}-slide`} key={slide.style} hidden={index !== i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}: ${slide.label}`}>
          <h2 className="hero-banner-sr"><GoldAI text={slide.first} /> <GoldAI text={slide.second} /></h2>
          <p className="hero-banner-sr">{slide.description}</p>
          <a className="hero-banner-link" href={slide.href} aria-label={slide.action}>
            <span className="hero-approved-frame"><picture>
              {mobileArtwork && i === 0 && <source media="(max-width: 700px)" srcSet={firstMobile} />}
              <img className="hero-approved-art" src={slide.image} alt="" width={slide.width} height={slide.height} loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : undefined} decoding="async" />
            </picture></span>
            <span className="hero-banner-action">{slide.action}</span>
          </a>
        </article>)}
      </div>
      <div className="hero-banner-controls" onKeyDown={event => { if (event.target.tagName !== 'SELECT' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) { event.preventDefault(); select(current => current + (event.key === 'ArrowRight' ? 1 : -1)); } }}>
        <button type="button" className="hero-banner-arrow" aria-label="Previous banner" onClick={() => select(current => current - 1)}>‹</button>
        <select aria-label="Choose a banner" value={index} onChange={event => select(Number(event.target.value))}>{slides.map((slide, i) => <option value={i} key={slide.style}>{i + 1} / {slides.length} · {slide.label}</option>)}</select>
        <button type="button" className="hero-banner-arrow" aria-label="Next banner" onClick={() => select(current => current + 1)}>›</button>
      </div>
    </section>
  </div>;
}
