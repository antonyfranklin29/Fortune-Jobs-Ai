import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
const current = () => screen.getByRole('group', { name: /^\d of 3:/ }).getAttribute('aria-label');

it('keeps a keyword H1 and three real destinations without Play, form submission or network calls', () => {
  const submit = vi.fn(event => event.preventDefault());
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  render(<form onSubmit={submit}><HeroBanners /></form>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Free AI job search and ATS resume score');
  expect(screen.queryByRole('button', { name: /play/i })).toBeNull();
  expect(screen.getByRole('link', { name: 'Find your next role →' }).getAttribute('href')).toBe('/jobs/');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  expect(screen.getByRole('link', { name: 'Explore resume tools →' }).getAttribute('href')).toBe('./resume-search.html');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  expect(screen.getByRole('link', { name: 'Organize your search →' }).getAttribute('href')).toBe('./application-tracker.html');
  expect(submit).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
});

it('waits five seconds initially, rotates every five idle seconds and wraps', () => {
  render(<HeroBanners />);
  tick(4999); expect(current()).toContain('1 of 3');
  tick(1); expect(current()).toContain('2 of 3');
  tick(5000); expect(current()).toContain('3 of 3');
  tick(5000); expect(current()).toContain('1 of 3');
});

it('manual navigation and search input activity each restart the full idle window', () => {
  render(<><HeroBanners /><input aria-label="Search fixture" /></>);
  tick(4000); fireEvent.click(screen.getByRole('button', { name: 'Next banner' }));
  tick(4999); expect(current()).toContain('2 of 3');
  tick(1); expect(current()).toContain('3 of 3');
  tick(4000); fireEvent.input(screen.getByRole('textbox'), { target: { value: 'analyst' } });
  tick(4999); expect(current()).toContain('3 of 3');
  tick(1); expect(current()).toContain('1 of 3');
});

it('supports swiping and keyboard arrows, without treating vertical scrolling as a swipe', () => {
  const { container } = render(<HeroBanners />);
  const viewport = container.querySelector('.hero-banner-window');
  const pointer = (type, x, y) => { const event = new Event(type, { bubbles: true }); Object.assign(event, { clientX: x, clientY: y }); fireEvent(viewport, event); };
  pointer('pointerdown', 200, 80); pointer('pointerup', 100, 85);
  expect(current()).toContain('2 of 3');
  pointer('pointerdown', 100, 80); pointer('pointerup', 105, 200);
  expect(current()).toContain('2 of 3');
  fireEvent.keyDown(screen.getByRole('button', { name: 'Next banner' }), { key: 'ArrowRight' });
  expect(current()).toContain('3 of 3');
});

it('respects reduced motion while retaining manual navigation', () => {
  media.matches = true; render(<HeroBanners />); tick(15000);
  expect(current()).toContain('1 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' })); tick(15000);
  expect(current()).toContain('2 of 3');
});

it('does not hide a banner link while a keyboard user is focused on it', () => {
  render(<HeroBanners />);
  const link = screen.getByRole('link', { name: 'Find your next role →' });
  link.focus(); tick(10000);
  expect(current()).toContain('1 of 3'); expect(document.activeElement).toBe(link);
  link.blur(); tick(5000);
  expect(current()).toContain('2 of 3');
});

it('can pause persistently, navigate manually while paused, and resume the idle timer', () => {
  render(<HeroBanners />);
  fireEvent.click(screen.getByRole('button', { name: 'Pause automatic banners' })); tick(15000);
  expect(current()).toContain('1 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Next banner' })); tick(15000);
  expect(current()).toContain('2 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Resume automatic banners' })); tick(4999);
  expect(current()).toContain('2 of 3'); tick(1);
  expect(current()).toContain('3 of 3');
});

it('stops when offscreen and cleans up its timer on unmount', () => {
  const { unmount } = render(<HeroBanners />);
  act(() => visibility([{ isIntersecting: false }])); tick(15000);
  expect(current()).toContain('1 of 3');
  act(() => visibility([{ isIntersecting: true }])); tick(5000);
  expect(current()).toContain('2 of 3');
  unmount(); expect(vi.getTimerCount()).toBe(0);
});

it('retains the factual homepage introduction visibly below the search experience', () => {
  render(<HomeSections answer={HOME_ANSWER} />);
  expect(screen.getByText(HOME_ANSWER).closest('.why-us')).toBeTruthy();
});
