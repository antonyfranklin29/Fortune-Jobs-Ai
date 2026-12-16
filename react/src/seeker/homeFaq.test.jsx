import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createRequire } from 'node:module';
import { HOME_FAQ, HOME_ANSWER } from './homeFaq.js';
import { SearchForm } from './SearchForm.jsx';
import { HomeSections } from './HomeSections.jsx';

const require = createRequire(import.meta.url);
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

afterEach(cleanup);

// scripts/seo.cjs builds the FAQPage structured data from this block; Google requires that
// structured data match what visitors see, so the visible FAQ must say the same thing.
function prerenderFaq() {
  const html = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
  const block = html.match(/<h2>Frequently asked questions<\/h2>([\s\S]*?)<\/main>/)[1];
  const un = (t) => t.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
  return [...block.matchAll(/<h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map(([, q, a]) => ({ q: un(q), a: un(a) }));
}

describe('home page FAQ', () => {
  it('uses the same 40–80 word answer immediately below the H1 after hydration', () => {
    const html = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
    expect(html).toContain(HOME_ANSWER);
    expect(HOME_ANSWER.split(/\s+/).length).toBeGreaterThanOrEqual(40);
    expect(HOME_ANSWER.split(/\s+/).length).toBeLessThanOrEqual(80);
    render(<SearchForm heading="Free AI job search and ATS resume score" answer={HOME_ANSWER} />);
    expect(screen.getByRole('heading', {level: 1}).nextElementSibling.textContent).toBe(HOME_ANSWER);
  });
  it('never shows a hand-maintained job count or "as of" date (the homepage is not rebuilt nightly)', () => {
    const html = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
    const stale = /\b\d{1,3}(,\d{3})+\+? (open )?jobs\b|\bas of (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}/i;
    for (const text of [HOME_ANSWER, ...HOME_FAQ.flatMap(({q, a}) => [q, a]), html]) expect(text).not.toMatch(stale);
  });
  it('matches the prerendered FAQ that feeds the FAQPage structured data', () => {
    expect(HOME_FAQ).toEqual(prerenderFaq());
  });

  it('shows every question and answer on the page', () => {
    render(<HomeSections />);
    expect(screen.getByRole('heading', { level: 2, name: 'Frequently asked questions' })).toBeTruthy();
    for (const { q, a } of HOME_FAQ) {
      expect(screen.getByRole('heading', { level: 3, name: q })).toBeTruthy();
      expect(screen.getByText(a)).toBeTruthy();
    }
  });
});
