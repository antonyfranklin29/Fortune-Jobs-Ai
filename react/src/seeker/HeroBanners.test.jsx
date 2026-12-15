import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HERO_SLIDES } from './heroSlides.js';
import { HeroBanners } from './HeroBanners.jsx';
import { HomeSections } from './HomeSections.jsx';
import { HOME_ANSWER } from './homeFaq.js';

let media, visibility;
beforeEach(() => {
  vi.useFakeTimers();
  media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => media);
  vi.stubGlobal('IntersectionObserver', class { constructor(callback) { visibility = callback; } observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const tick = milliseconds => act(() => vi.advanceTimersByTime(milliseconds));
const current = () => screen.getByRole('group', { name: /^\d+ of 10:/ }).getAttribute('aria-label');

it('keeps a keyword H1 and ten real destinations without Play, form submission or network calls', () => {
  const submit = vi.fn(event => event.preventDefault());
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  render(<form onSubmit={submit}><HeroBanners /></form>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Free AI job search and ATS resume score');
  expect(screen.queryByRole('button', { name: /play|pause|resume automatic/i })).toBeNull();
  expect(screen.getByRole('link', { name: 'Browse jobs →' }).getAttribute('href')).toBe('/jobs/');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  expect(screen.getByRole('link', { name: 'Check your resume →' }).getAttribute('href')).toBe('./resume-search.html');
  fireEvent.change(screen.getByRole('combobox', { name: 'Choose a banner' }), { target: { value: '3' } });
  expect(screen.getByRole('link', { name: 'Open your tracker →' }).getAttribute('href')).toBe('./application-tracker.html');
  expect(submit).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
});

it('waits three seconds initially, rotates every three idle seconds and wraps', () => {
  render(<HeroBanners />);
  tick(2999); expect(current()).toContain('1 of 10');
  tick(1); expect(current()).toContain('2 of 10');
  tick(3000); expect(current()).toContain('3 of 10');
  for (let i = 3; i <= 10; i++) { tick(3000); expect(current()).toContain(`${i === 10 ? 1 : i + 1} of 10`); }
});

it('manual navigation and search input activity each restart the full idle window', () => {
  render(<><HeroBanners /><input aria-label="Search fixture" /></>);
  tick(2000); fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  tick(2999); expect(current()).toContain('2 of 10');
  tick(1); expect(current()).toContain('3 of 10');
  tick(2000); fireEvent.input(screen.getByRole('textbox'), { target: { value: 'analyst' } });
  tick(2999); expect(current()).toContain('3 of 10');
  tick(1); expect(current()).toContain('4 of 10');
});

it('supports swiping and keyboard arrows, without treating vertical scrolling as a swipe', () => {
  const { container } = render(<HeroBanners />);
  const viewport = container.querySelector('.hero-banner-window');
  const pointer = (type, x, y) => { const event = new Event(type, { bubbles: true }); Object.assign(event, { clientX: x, clientY: y }); fireEvent(viewport, event); };
  pointer('pointerdown', 200, 80); pointer('pointerup', 100, 85);
  expect(current()).toContain('2 of 10');
  pointer('pointerdown', 100, 80); pointer('pointerup', 105, 200);
  expect(current()).toContain('2 of 10');
  fireEvent.keyDown(screen.getByRole('button', { name: 'Next banner' }), { key: 'ArrowRight' });
  expect(current()).toContain('3 of 10');
});

it('respects reduced motion while retaining manual navigation', () => {
  media.matches = true; render(<HeroBanners />); tick(13000);
  expect(current()).toContain('1 of 10');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' })); tick(13000);
  expect(current()).toContain('2 of 10');
});

it('does not hide a banner link while a keyboard user is focused on it', () => {
  render(<HeroBanners />);
  const link = screen.getByRole('link', { name: 'Browse jobs →' });
  link.focus(); tick(10000);
  expect(current()).toContain('1 of 10'); expect(document.activeElement).toBe(link);
  link.blur(); tick(3000);
  expect(current()).toContain('2 of 10');
});

it('provides ten distinct slides, gold AI text and accurate prefiltered destinations', () => {
  const { container } = render(<HeroBanners />);
  expect(HERO_SLIDES).toHaveLength(10);
  expect(new Set(HERO_SLIDES.map(s => s.style)).size).toBe(10);
  for (let i = 0; i < 10; i++) {
    fireEvent.change(screen.getByRole('combobox', { name: 'Choose a banner' }), { target: { value: String(i) } });
    expect(current()).toContain(`${i + 1} of 10`);
    const slide = container.querySelector('.hero-banner-slide:not([hidden])');
    expect(slide.querySelector('.hero-approved-art').getAttribute('src')).toBe(HERO_SLIDES[i].image);
    expect(slide.querySelector('.hero-approved-art').getAttribute('width')).toBe(String(HERO_SLIDES[i].width));
    expect(slide.querySelector('h2').textContent).toBe(`${HERO_SLIDES[i].first} ${HERO_SLIDES[i].second}`);
    expect(slide.querySelector('a').getAttribute('href')).toBe(HERO_SLIDES[i].href);
  }
  expect(HERO_SLIDES[5].href).toBe('/jobs/remote/');
  expect(HERO_SLIDES[6].href).toBe('/jobs/entry-level/');
  expect(new URL(HERO_SLIDES[7].href, 'https://fortunejobsai.com').searchParams.get('sponsorship')).toBe('opt_friendly');
  expect(container.querySelectorAll('.hero-approved-art')).toHaveLength(10);
  expect(container.querySelector('.hero-approved-art').getAttribute('loading')).toBe('eager');
  expect([...container.querySelectorAll('.hero-approved-art')].slice(1).every(i => i.getAttribute('loading') === 'lazy')).toBe(true);
});

it('supplies responsive high-density artwork instead of preview-sized crops', () => {
  const { container } = render(<HeroBanners />);
  for (let i=0; i<10; i++) {
    const data=HERO_SLIDES[i], image=container.querySelectorAll('.hero-approved-art')[i];
    expect(data.width).toBeGreaterThanOrEqual(1581);
    expect(image.getAttribute('srcset')).toContain('640w');
    expect(image.getAttribute('srcset')).toContain('1280w');
    expect(image.getAttribute('srcset')).toContain(`${data.width}w`);
    expect(image.getAttribute('sizes')).toContain('527px');
  }
});

it('holds an open native picker even after a touch interaction', () => {
  render(<HeroBanners />);
  const picker = screen.getByRole('combobox', { name: 'Choose a banner' });
  fireEvent.pointerDown(picker); fireEvent.pointerUp(picker); picker.focus(); tick(12000);
  expect(current()).toContain('1 of 10'); picker.blur(); tick(3000);
  expect(current()).toContain('2 of 10');
});

it('holds the slide while a mouse reader hovers, then restarts the three-second window', () => {
  const { container } = render(<HeroBanners />);
  const root = container.querySelector('.home-banner-intro');
  const enter = new Event('pointerenter'); Object.assign(enter, { pointerType: 'mouse' });
  fireEvent(root, enter); tick(12000); expect(current()).toContain('1 of 10');
  fireEvent(root, new Event('pointerleave')); tick(2999); expect(current()).toContain('1 of 10');
  tick(1); expect(current()).toContain('2 of 10');
});

it('stops when offscreen and cleans up its timer on unmount', () => {
  const { unmount } = render(<HeroBanners />);
  act(() => visibility([{ isIntersecting: false }])); tick(13000);
  expect(current()).toContain('1 of 10');
  act(() => visibility([{ isIntersecting: true }])); tick(3000);
  expect(current()).toContain('2 of 10');
  unmount(); expect(vi.getTimerCount()).toBe(0);
});

it('retains the factual homepage introduction visibly below the search experience', () => {
  render(<HomeSections answer={HOME_ANSWER} />);
  expect(screen.getByText(HOME_ANSWER).closest('.why-us')).toBeTruthy();
});
