import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

// Every dependency that could start auth, catalogue, partner or material traffic
// is replaced. These exercise the real ResultsPage request/render lifecycle.
const fixture = vi.hoisted(() => ({
  liveSearch: vi.fn(), quickMatches: vi.fn(), recentJobs: vi.fn(),
  getSession: vi.fn(), mySubscription: vi.fn(),
}));
vi.mock('./liveSearch.js', () => ({ liveSearch: fixture.liveSearch }));
vi.mock('./catalogue.js', () => ({
  quickMatches: fixture.quickMatches, recentJobs: fixture.recentJobs,
  guestMatchProfile: () => null, searchState: () => 'VA',
}));
vi.mock('../shared/supabase.js', () => ({
  jobKey: job => job.apply_url,
  supabase: {
    auth: { getSession: fixture.getSession },
    from: () => { throw new Error('Unexpected database access in signed-out fixture'); },
  },
}));
vi.mock('../shared/billing.js', () => ({
  PRO: { results: 50 }, isActive: () => false, mySubscription: fixture.mySubscription,
}));
vi.mock('../shared/Shell.jsx', () => ({ Header: () => null, Footer: () => null, MobileTabs: () => null }));
vi.mock('./SearchForm.jsx', () => ({ SearchForm: () => <div>Search form fixture</div> }));
vi.mock('./PartnerJobs.jsx', () => ({ PartnerJobs: () => null, partnerQuery: () => null }));
vi.mock('./CatalogueDiscovery.jsx', () => ({ SearchAlternatives: () => <aside data-testid="alternatives">Broader searches</aside> }));
vi.mock('../shared/applicationMaterials.js', () => ({ persistPendingMaterials: vi.fn() }));
vi.mock('../shared/jobTags.js', () => ({ careRole: () => null, matchesJobTags: () => true }));
vi.mock('./JobViews.jsx', () => ({
  JobList: ({ jobs }) => <ul aria-label="Recent job listings">{jobs.map(job => <li key={job.apply_url}>{job.job_title}</li>)}</ul>,
  JobDetail: ({ job }) => <article data-testid="detail">{job.job_title}</article>,
}));
vi.mock('./MatchPanel.jsx', () => ({ MatchPanel: () => null }));
vi.mock('./SignupNudge.jsx', () => ({ SignupNudge: () => null }));
vi.mock('../shared/ProCard.jsx', () => ({ ProCard: () => null }));

let ResultsPage;
beforeAll(async () => {
  window.history.replaceState({}, '', '/results.html?mode=live&q=Software+Engineer&location=Virginia&country=us');
  ({ ResultsPage } = await import('./ResultsPage.jsx'));
});
beforeEach(() => {
  vi.resetAllMocks();
  fixture.getSession.mockResolvedValue({ data: { session: null } });
  fixture.mySubscription.mockResolvedValue(null);
  fixture.liveSearch.mockResolvedValue({ jobs: [], status: 'complete' });
  fixture.quickMatches.mockResolvedValue([]);
  fixture.recentJobs.mockResolvedValue([]);
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Real network forbidden in this fixture'); }));
});
afterEach(async () => {
  cleanup();
  await act(async () => {});
  vi.unstubAllGlobals();
});

const job = title => ({ job_title: title, company: 'Example Company', location: 'Richmond, VA', apply_url: `https://example.test/${encodeURIComponent(title)}` });
const emptyCopy = /No live partner jobs for this search/;
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

it('shows genuine empty guidance only when the live search completed', async () => {
  render(<ResultsPage />);
  expect(await screen.findByText(emptyCopy)).toBeTruthy();
  expect(screen.queryByText(/Live search is temporarily unavailable/)).toBeNull();
  expect(screen.queryByText(/Some live job sources are temporarily unavailable/)).toBeNull();
  expect(fixture.quickMatches).not.toHaveBeenCalled();
});

it('shows availability and recovery options instead of no-jobs guidance when all sources fail', async () => {
  fixture.liveSearch.mockResolvedValue({ jobs: [], status: 'unavailable' });
  render(<ResultsPage />);
  expect(await screen.findByText(/Live search is temporarily unavailable/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Retry live search' })).toBeTruthy();
  const quick = screen.getByRole('link', { name: /Try Quick Match/i });
  const params = new URL(quick.href).searchParams;
  expect(params.get('mode')).toBe('quick');
  expect(params.get('q')).toBe('Software Engineer');
  expect(params.get('location')).toBe('Virginia');
  expect(screen.queryByText(emptyCopy)).toBeNull();
  expect(screen.queryByTestId('alternatives')).toBeNull();
});

it('keeps available jobs visible and explains that partial results are incomplete', async () => {
  fixture.liveSearch.mockResolvedValue({ jobs: [job('Available engineering role')], status: 'partial' });
  render(<ResultsPage />);
  expect(await screen.findByText(/Some live job sources are temporarily unavailable/)).toBeTruthy();
  expect(screen.getByTestId('detail').textContent).toBe('Available engineering role');
  expect(screen.getByRole('heading', { name: /1 job found/ })).toBeTruthy();
  expect(screen.queryByText(emptyCopy)).toBeNull();
});

it('does not claim no matching jobs when reachable sources are empty but another source failed', async () => {
  fixture.liveSearch.mockResolvedValue({ jobs: [], status: 'partial' });
  render(<ResultsPage />);
  expect(await screen.findByText(/Some live job sources are temporarily unavailable/)).toBeTruthy();
  expect(screen.queryByText(emptyCopy)).toBeNull();
  expect(screen.queryByTestId('alternatives')).toBeNull();
});

it('retries only on demand, clears stale outage copy and displays the recovered result', async () => {
  fixture.liveSearch.mockResolvedValueOnce({ jobs: [], status: 'unavailable' });
  fixture.liveSearch.mockResolvedValueOnce({ jobs: [job('Recovered role')], status: 'complete' });
  render(<ResultsPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry live search' }));
  expect(await screen.findByTestId('detail')).toBeTruthy();
  expect(screen.getByTestId('detail').textContent).toBe('Recovered role');
  expect(fixture.liveSearch).toHaveBeenCalledTimes(2);
  expect(fixture.liveSearch.mock.calls[0][2].aborted).toBe(true);
  expect(screen.queryByText(/Live search is temporarily unavailable/)).toBeNull();
  expect(screen.queryByText(emptyCopy)).toBeNull();
});

it('aborts an abandoned retry and ignores its late result after a new view succeeds', async () => {
  const abandoned = deferred();
  fixture.liveSearch.mockResolvedValueOnce({ jobs: [], status: 'partial' });
  fixture.liveSearch.mockReturnValueOnce(abandoned.promise);
  fixture.liveSearch.mockResolvedValueOnce({ jobs: [job('Current role')], status: 'complete' });
  const old = render(<ResultsPage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry live search' }));
  await waitFor(() => expect(fixture.liveSearch).toHaveBeenCalledTimes(2));
  const signal = fixture.liveSearch.mock.calls[1][2];
  old.unmount();
  expect(signal.aborted).toBe(true);
  render(<ResultsPage />);
  await screen.findByTestId('detail');
  await act(async () => abandoned.resolve({ jobs: [job('Stale role')], status: 'complete' }));
  expect(screen.getByTestId('detail').textContent).toBe('Current role');
  expect(screen.queryByText('Stale role')).toBeNull();
  expect(screen.queryByText(emptyCopy)).toBeNull();
});

it('preserves the specific H-1B data-readiness message instead of relabelling it as empty or an outage', async () => {
  fixture.liveSearch.mockRejectedValue(Object.assign(new Error('Filing history is not available yet.'), { code: 'H1B_UNAVAILABLE' }));
  render(<ResultsPage />);
  expect((await screen.findByRole('alert')).textContent).toContain('Filing history is not available yet.');
  expect(screen.queryByText(emptyCopy)).toBeNull();
  expect(screen.queryByText(/Live search is temporarily unavailable/)).toBeNull();
});

it('leaves a recent-jobs view safely while its independent subscription lookup is still pending', async () => {
  const subscription = deferred();
  fixture.mySubscription.mockReturnValueOnce(subscription.promise);
  // ResultsPage reads initial search params at module load. Load another instance
  // with no search so this exercises its independent recentJobs request branch.
  const previousUrl = window.location.pathname + window.location.search;
  window.history.replaceState({}, '', '/results.html');
  vi.resetModules();
  try {
    const { ResultsPage: RecentResultsPage } = await import('./ResultsPage.jsx');
    const view = render(<RecentResultsPage />);
    await screen.findByText(/No recent listings match these filters/);
    expect(fixture.recentJobs).toHaveBeenCalledTimes(1);
    expect(fixture.liveSearch).not.toHaveBeenCalled();
    view.unmount();
    // Vitest also fails this test run on any unhandled rejection from the
    // detached subscription promise after cleanup.
    await act(async () => {
      subscription.resolve(null);
      await subscription.promise;
      await new Promise(resolve => setTimeout(resolve, 0));
    });
  } finally {
    window.history.replaceState({}, '', previousUrl);
  }
});
