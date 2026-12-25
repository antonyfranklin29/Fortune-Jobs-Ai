import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { SearchForm } from './SearchForm.jsx';
import { HomeSections } from './HomeSections.jsx';
import { Footer } from '../shared/Shell.jsx';

afterEach(cleanup);

// The hydrated home page replaces the prerendered SEO block, so what crawlers index is this.
describe('home page SEO', () => {
  it('uses the keyword H1 on the home page and keeps the tagline H1 elsewhere', () => {
    render(<SearchForm heading="Free AI job search and ATS resume score" introLinks={<a href="/jobs/">Browse jobs by state and city</a>} sort="relevance" onSort={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Free AI job search and ATS resume score');
    expect(screen.getByText('Make your next move.').tagName).toBe('P');
    expect(screen.getByRole('link', { name: /state and city/ }).getAttribute('href')).toBe('/jobs/');
    cleanup();
    render(<SearchForm sort="relevance" onSort={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Make your next move.');
  });

  it('links role cards with a /jobs/ page and the /jobs/ hub', () => {
    render(<HomeSections />);
    const roleCards = within(screen.getByRole('heading', { name: 'Find jobs in your field' }).closest('section'));
    expect(roleCards.getByRole('link', { name: /Data Analyst/ }).getAttribute('href')).toBe('/jobs/data-analyst/');
    const directory = within(screen.getByRole('region', { name: 'Browse jobs and salaries' }));
    expect(directory.getByRole('link', { name: 'Data Analyst jobs' }).getAttribute('href')).toBe('/jobs/data-analyst/');
    expect(screen.getByRole('link', { name: /UX Designer/ }).getAttribute('href')).toContain('results.html');
    expect(screen.getByRole('link', { name: /Browse all jobs by state and city/ }).getAttribute('href')).toBe('/jobs/');
  });

  it('footer job categories point at indexable /jobs/ pages', () => {
    render(<Footer />);
    expect(screen.getByRole('link', { name: 'Software Engineer' }).getAttribute('href')).toBe('/jobs/software-engineer/');
    expect(screen.getByRole('link', { name: 'Jobs by state and city' }).getAttribute('href')).toBe('/jobs/');
  });
});
