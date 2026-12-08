import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { quickMatches, searchCity, searchState } from './catalogue.js';
import { workAuthorizationLabel } from './workAuthorization.js';

const now = new Date().toISOString();
const job = (title, company, location, n) => ({ job_title: title, company, location, salary: null, apply_url: `https://jobs.example.com/${n}`, employment_type: null, work_mode: null, is_remote: false, posted_at: now, category: 'IT Jobs', country: 'us', job_description: '', source: 'greenhouse', closed_at: null });

beforeEach(() => { window.FJ_CONFIG = { url: 'https://db.example.com', key: 'test' }; });
afterEach(() => vi.unstubAllGlobals());

describe('searchCity', () => {
  it('reads the city from the location and normalises aliases', () => {
    expect(searchCity({ location: 'Chicago, IL' })).toBe('chicago');
    expect(searchCity({ location: 'NYC' })).toBe('new york');
    expect(searchCity({ city: 'St. Louis' })).toBe('st. louis');
    expect(searchCity({ location: 'Ohio', location_scope: 'region' })).toBe('');
    expect(searchCity({ location: 'a*b(c),x' })).toBe('a b c');
  });
});

describe('quickMatches with a city', () => {
  it.each([
    ['Entry level','Junior Software Engineer'],
    ['Associate','Software Engineer Associate'],
    ['Mid-Senior level','Senior Software Engineer']
  ])('honours the visible %s experience filter instead of rejecting every candidate',async(experience,title)=>{
    const rows=['Junior Software Engineer','Software Engineer Associate','Senior Software Engineer','Software Engineer'].map((t,i)=>job(t,`Employer ${i}`,'Reston, VA',i));
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(rows))));
    const matches=await quickMatches('Software Engineer',{experience,location:'Virginia',country:'us'});
    expect(matches.map(row=>row.job_title)).toEqual([title]);
  });

  it('honours On-site without inventing the work mode of unknown listings',async()=>{
    const rows=[{...job('Software Engineer','Office employer','Reston, VA',1),work_mode:'onsite'},job('Software Engineer','Unknown employer','Reston, VA',2),{...job('Software Engineer','Hybrid employer','Reston, VA',3),work_mode:'hybrid'}];
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify(rows))));
    const matches=await quickMatches('Software Engineer',{work_mode:'On-site',country:'us'});
    expect(matches.map(row=>row.company)).toEqual(['Office employer']);
  });

  it('finds the city jobs that the nationwide top candidates leave out', async () => {
    const national = Array.from({ length: 300 }, (_, i) => job('Software Engineer', `Co ${i}`, 'Austin, TX', i));
    national[0] = job('DevOps Engineer', 'Chi Ops', 'Chicago, IL', 'devops');
    const chicago = [job('Software Engineer', 'Acme', 'Chicago, IL', 'a'), job('Software Engineer II', 'Beta', 'Chicago, IL', 'b')];
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      urls.push(String(url));
      const body = String(url).includes('location=ilike') ? chicago : national;
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    const top = await quickMatches('Software Engineer', { location: 'Chicago, IL' });
    expect(urls.some(u => decodeURIComponent(u).includes('location=ilike.*chicago*'))).toBe(true);
    expect(top.map(j => j.company)).toEqual(expect.arrayContaining(['Acme', 'Beta']));
    expect(top.every(j => j.location.startsWith('Chicago'))).toBe(true);
  });

  it('asks for at most 100 candidates per query', async () => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => { urls.push(String(url)); return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }); }));
    await quickMatches('data analyst', {});
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every(u => new URL(u).searchParams.get('limit') === '100')).toBe(true);
  });

  it('does not add a city query when there is no city', async () => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => { urls.push(String(url)); return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }); }));
    await quickMatches('Data Analyst', {});
    expect(urls.some(u => u.includes('location='))).toBe(false);
  });
});

describe('state searches', () => {
  it('recognises a state by name or code, but not city names', () => {
    expect(searchState({ location: 'New Jersey' })).toBe('NJ');
    expect(searchState({ location: 'nj' })).toBe('NJ');
    expect(searchState({ location: 'Texas, USA' })).toBe('TX');
    expect(searchState({ location: 'Ohio', location_scope: 'region', region: 'Ohio' })).toBe('OH');
    expect(searchState({ location: 'Chicago, IL' })).toBe('');
    expect(searchState({ location: 'New York' })).toBe('');
    expect(searchState({ location: 'Washington' })).toBe('');
    expect(searchState({ location: 'Edison' })).toBe('');
  });

  it('asks the database for that state and keeps its jobs', async () => {
    const urls = [];
    const nj = [job('Data Analyst', 'Acme', 'Newark, NJ', 'a'), job('Senior Data Analyst', 'Beta', 'Edison, NJ', 'b'), job('Data Analyst', 'Gamma', 'Parsippany, Morris County', 'c')];
    vi.stubGlobal('fetch', vi.fn(async (url) => { urls.push(new URL(url)); return Response.json(nj); }));
    const top = await quickMatches('Data Analyst', { location: 'New Jersey' });
    expect(urls[0].searchParams.get('state_code')).toBe('eq.NJ');
    expect(urls.some(u => u.searchParams.get('location'))).toBe(false);
    expect(top.map(j => j.company)).toEqual(expect.arrayContaining(['Acme', 'Beta', 'Gamma']));
  });
});

describe('catalogue retry', () => {
  it('retries once when the database times out', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1 ? new Response('{}', { status: 500 }) : new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }))));
    await quickMatches('Data Analyst', {});
    expect(n).toBe(3); // one retry, followed by the separate stored-partner candidate read
  });
});

describe('work authorization', () => {
  it.each(['sponsors', 'opt_friendly'])('applies %s before the catalogue limit', async (sponsorship) => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async url => {
      urls.push(new URL(url));
      return Response.json([]);
    }));
    await quickMatches('Data Analyst', { sponsorship, location: 'Chicago, IL' });
    expect(urls.length).toBeGreaterThan(0);
    for (const { searchParams } of urls) {
      expect(searchParams.get('sponsorship')).toBe(`eq.${sponsorship}`);
      expect(searchParams.get('select')).toContain('sponsorship');
    }
  });

  it('preserves unknown listings and keyword search when hiding restrictions', async () => {
    const urls = [];
    vi.stubGlobal('fetch', vi.fn(async url => {
      urls.push(new URL(url));
      return Response.json([]);
    }));
    await quickMatches('Data Analyst', { sponsorship: 'hide_no_sponsorship' });
    expect(urls[0].searchParams.get('and')).toBe('(or(search_text.ilike.*data*,search_text.ilike.*analyst*),or(sponsorship.is.null,sponsorship.neq.no_sponsorship))');
    await quickMatches('', { sponsorship: 'hide_no_sponsorship' });
    expect(urls.at(-1).searchParams.get('or')).toBe('(sponsorship.is.null,sponsorship.neq.no_sponsorship)');
  });

  it('describes explicit signals and leaves unknown listings unbadged', () => {
    expect(workAuthorizationLabel('sponsors')).toBe('Mentions visa sponsorship');
    expect(workAuthorizationLabel('opt_friendly')).toBe('Mentions OPT/CPT');
    expect(workAuthorizationLabel(null)).toBe('');
    expect(workAuthorizationLabel('unknown')).toBe('');
  });
});

describe('city and state locations', () => {
  it('shows "City, ST" instead of a county', async () => {
    const row = { ...job('Data Analyst', 'Acme', 'Parsippany Troy Hills, Morris County', 'p'), state_code: 'NJ' };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([row])));
    const top = await quickMatches('Data Analyst', { location: 'New Jersey' });
    expect(top[0].location).toBe('Parsippany Troy Hills, NJ');
  });
});
