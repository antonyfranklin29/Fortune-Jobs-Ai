import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AiJobTools, SkillGap, SmartSearch, smartSearchParams, tailoredText } from './AiTools.jsx';
import { AiPostWriter, postText } from '../employer/EmployerAi.jsx';
import { salaryTop } from './catalogue.js';

vi.mock('../shared/applicationMaterials.js', () => ({ loadMaterialContext: vi.fn(async () => ({ userId: null, identity: {}, materials: {} })), watchMaterialAccount: vi.fn(async () => () => {}), keepMaterial: vi.fn() }));

const job = { job_title: 'Power BI Developer', company: 'Fixture Co', apply_url: 'https://x.test/1', job_description: '<p>Build dashboards</p>' };

describe('AI tools', () => {
  afterEach(cleanup);
  it('smart search keeps only allowed filter values', () => {
    const p = smartSearchParams({ q: 'Power BI', location: 'New Jersey', work_mode: 'Remote', job_type: 'Gig', date_posted: '7', country: 'zz', salary_min: 120000 });
    expect(Object.fromEntries(p)).toEqual({ mode: 'quick', q: 'Power BI', location: 'New Jersey', work_mode: 'Remote', date_posted: '7', salary_min: '120000' });
  });

  it('smart search sends the sentence and opens results', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, result: { q: 'Data Analyst', location: 'Chicago' } });
    const go = vi.fn();
    render(<SmartSearch call={call} go={go} />);
    fireEvent.change(screen.getByLabelText(/describe the job/i), { target: { value: 'data analyst jobs in chicago' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith('./results.html?mode=quick&q=Data+Analyst&location=Chicago'));
    expect(call).toHaveBeenCalledWith('smart_search', { query: 'data analyst jobs in chicago' });
  });

  it('job tools show the fit answer and reuse it', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, result: { fit: 'strong', headline: 'You match the core work.', strengths: ['Power BI'], gaps: [], advice: 'Apply.' } });
    render(<AiJobTools job={job} call={call} />);
    fireEvent.click(screen.getByRole('button', { name: /Why this fits me/ }));
    expect(await screen.findByText('You match the core work.', { exact: false })).toBeTruthy();
    expect(call.mock.calls[0][1].job).toEqual({ title: 'Power BI Developer', company: 'Fixture Co', location: '', description: 'Build dashboards', apply_url: 'https://x.test/1' });
    fireEvent.click(screen.getByRole('button', { name: /Why this fits me/ }));
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('signed-out and missing resume errors link to the fix', async () => {
    const call = vi.fn().mockResolvedValueOnce({ ok: false, status: 401, error: 'Sign in to use AI features.' }).mockResolvedValueOnce({ ok: false, status: 400, error: 'Add your resume to your profile first.', need: 'resume' });
    render(<AiJobTools job={job} call={call} />);
    fireEvent.click(screen.getByRole('button', { name: /Tailor my resume/ }));
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toMatch(/^\.\/login\.html\?next=/);
    fireEvent.click(screen.getByRole('button', { name: /Interview prep/ }));
    expect((await screen.findByRole('link', { name: 'Add your resume' })).getAttribute('href')).toBe('./profile.html#resume');
  });

  it('skill gap plan renders gaps', async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, result: { ready_now: 'almost', have: ['SQL'], gaps: [{ skill: 'Spark', why: 'Big data', how_to_learn: 'Databricks Academy', weeks: 4 }], related_roles: ['BI Developer'] } });
    render(<SkillGap call={call} />);
    fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Data Engineer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Build my plan' }));
    expect(await screen.findByText('Spark')).toBeTruthy();
    expect(call).toHaveBeenCalledWith('skill_gap', { target_role: 'Data Engineer' });
  });

  it('post writer fills the description', async () => {
    const onUse = vi.fn();
    const call = vi.fn().mockResolvedValue({ ok: true, result: { summary: 'Join us. We build data platforms for hospitals.', responsibilities: ['Build pipelines'], requirements: ['SQL'], nice_to_have: [], missing_info: ['Salary range'] } });
    render(<AiPostWriter title="Data Engineer" company="Co" onUse={onUse} call={call} />);
    fireEvent.click(screen.getByRole('button', { name: /Write the description with AI/ }));
    fireEvent.change(screen.getByLabelText(/key points/), { target: { value: 'Azure, Spark, hybrid NJ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write description' }));
    expect(await screen.findByText('Salary range')).toBeTruthy();
    expect(onUse).not.toHaveBeenCalled(); // never inserted automatically
    fireEvent.click(screen.getByRole('button', { name: 'Use this draft' }));
    expect(onUse).toHaveBeenCalledWith('Join us. We build data platforms for hospitals.\n\nWhat you will do\n• Build pipelines\n\nWhat you need\n• SQL');
  });

  it('post writer reports an unusable draft instead of inserting it', async () => {
    const onUse = vi.fn();
    const call = vi.fn().mockResolvedValue({ ok: true, result: { summary: '' } });
    render(<AiPostWriter title="Data Engineer" current="My own words" onUse={onUse} call={call} />);
    fireEvent.click(screen.getByRole('button', { name: /Write the description with AI/ }));
    fireEvent.change(screen.getByLabelText(/key points/), { target: { value: 'Azure, Spark, hybrid NJ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write description' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(onUse).not.toHaveBeenCalled();
  });

  it('salary floor parsing', () => {
    expect(salaryTop('$80,000 - $95,000')).toBe(95000);
    expect(salaryTop('$55/hr')).toBe(114400);
    expect(salaryTop('$120k')).toBe(120000);
    expect(salaryTop('')).toBe(0);
    expect(salaryTop('$85,000 base plus $150,000 equity')).toBe(85000);
    expect(salaryTop('CAD 125,000')).toBe(0);
    expect(salaryTop('Competitive, 401k')).toBe(0);
  });

  it('text helpers', () => {
    expect(tailoredText({ summary: 'S', experience: [{ role: 'Analyst', bullets: ['A'] }], skills: ['SQL'] })).toBe('S\n\nAnalyst\n• A\n\nSkills: SQL');
    expect(postText({ summary: 'S' })).toBe('S');
  });
});


describe('ready-to-send materials', () => {
  afterEach(cleanup);
  const identity = { name: 'Test Student', email: 'student@example.com', education: 'Example University' };
  const services = () => ({ loadMaterialContext: vi.fn(async () => ({ userId: 'u1', session: { access_token: 'fixture-token', user: { id: 'u1' } }, identity, materials: {} })),
    watchMaterialAccount: vi.fn(async () => () => {}), keepMaterial: vi.fn(async () => 'Saved with this job.') });
  it('shows both document tools and keeps generated letters with their identity', async () => {
    const materialServices = services();
    const result = { greeting: 'Dear Hiring Team,', paragraphs: ['One.', 'Two.', 'Three.'], closing: 'Kind regards,', not_supported: ['AWS'] };
    const call = vi.fn(async () => ({ ok: true, result }));
    render(<AiJobTools job={{ ...job, apply_url: 'https://example.test/material' }} call={call} materialServices={materialServices} />);
    expect(screen.getByRole('button', { name: /Tailor my resume/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Write a cover letter/ }));
    expect(await screen.findByText('Dear Hiring Team,')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download .docx' })).toBeTruthy();
    expect(materialServices.keepMaterial).toHaveBeenCalledWith(expect.any(Object), 'cover_letter', expect.objectContaining({ result, identity }), 'u1');
    expect(call.mock.calls[0][2].session.access_token).toBe('fixture-token');
    expect(JSON.stringify(materialServices.keepMaterial.mock.calls)).not.toContain('fixture-token');
  });
  it('reopens saved results without another AI action', async () => {
    const materialServices = services(), call = vi.fn();
    materialServices.loadMaterialContext.mockResolvedValue({ userId: 'u1', identity,
      materials: { cover_letter: { result: { greeting: 'Stored letter', paragraphs: ['A', 'B', 'C'] }, identity } } });
    render(<AiJobTools job={{ ...job, apply_url: 'https://example.test/stored' }} call={call} materialServices={materialServices} />);
    await vi.waitFor(() => expect(materialServices.loadMaterialContext).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: /Write a cover letter/ }));
    expect(await screen.findByText('Stored letter')).toBeTruthy(); expect(call).not.toHaveBeenCalled();
  });
  it('discards an in-flight document when the signed-in account changes', async () => {
    const materialServices = services();
    let changed, finish;
    materialServices.watchMaterialAccount = vi.fn(async callback => { changed = callback; return () => {}; });
    const call = vi.fn(() => new Promise(resolve => { finish = resolve; }));
    render(<AiJobTools job={{ ...job, apply_url: 'https://example.test/account-switch' }} call={call} materialServices={materialServices} />);
    fireEvent.click(screen.getByRole('button', { name: /Write a cover letter/ }));
    await vi.waitFor(() => expect(call).toHaveBeenCalledOnce());
    materialServices.loadMaterialContext.mockResolvedValue({ userId: 'u2', identity: { name: 'Other Student' }, materials: {} });
    await act(async () => {
      changed();
      finish({ ok: true, result: { greeting: 'Private original draft', paragraphs: ['A', 'B', 'C'], closing: 'Regards' } });
    });
    expect(screen.queryByText('Private original draft')).toBeNull();
    expect(materialServices.keepMaterial).not.toHaveBeenCalled();
  });
});
