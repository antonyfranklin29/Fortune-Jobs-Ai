// AI Studio: one page for the AI tools. Resume tools link out; the job tools run on a job
// description the person pastes; the skill gap plan uses their saved resume.
import React, { useState } from 'react';
import { Footer, Header, MobileTabs } from '../shared/Shell.jsx';
import { AiJobTools, SkillGap } from '../seeker/AiTools.jsx';
import '../styles/dashboard.css';
import './studio.css';

const MIN_DESCRIPTION = 200;

export function PastedJob({ Tools = AiJobTools }) {
  const [form, setForm] = useState({ title: '', company: '', description: '' });
  const [job, setJob] = useState(null);
  const ready = form.title.trim() && form.description.trim().length >= MIN_DESCRIPTION;
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setJob(null); };
  function submit(e) {
    e.preventDefault();
    if (!ready) return;
    setJob({ job_title: form.title.trim(), company: form.company.trim(), location: '', apply_url: '', job_description: form.description.trim() });
  }
  return <section className="studio-card" aria-labelledby="studio-job">
    <h2 id="studio-job">Tools for any job</h2>
    <p>Paste a job you found anywhere. Get a cover letter, a resume tailored to it, interview practice and an honest fit check.</p>
    <form className="studio-job-form" onSubmit={submit}>
      <div className="studio-row">
        <label>Job title<input value={form.title} onChange={set('title')} maxLength={160} placeholder="e.g. Data Analyst" required /></label>
        <label><span>Company <span className="studio-optional">(optional)</span></span><input value={form.company} onChange={set('company')} maxLength={200} placeholder="e.g. Acme Corp" /></label>
      </div>
      <label>Job description<textarea value={form.description} onChange={set('description')} maxLength={12000} rows={8} placeholder="Paste the full job description here" required /></label>
      {form.description.trim().length > 0 && form.description.trim().length < MIN_DESCRIPTION && <p className="studio-hint">Paste a bit more of the description so the AI has enough to work with.</p>}
      <button type="submit" disabled={!ready}>Use this job</button>
    </form>
    {job && <Tools job={job} standalone />}
  </section>;
}

export function AiStudioPage() {
  return <div className="dashboard"><Header />
    <main className="studio">
      <header className="studio-intro">
        <p className="studio-kicker">AI STUDIO</p>
        <h1>Your AI career tools, in one place</h1>
        <p>Build and check your resume, prepare for a specific job, and plan your next skills. Sign in to use the AI tools; free accounts get a daily allowance and Pro gets more.</p>
      </header>
      <section className="studio-card" aria-labelledby="studio-resume">
        <h2 id="studio-resume">Resume tools</h2>
        <div className="studio-links">
          <a href="./resume-builder.html"><strong>Resume builder</strong><span>Build an ATS-friendly resume and download a PDF.</span></a>
          <a href="./resume-search.html"><strong>Free ATS resume score</strong><span>Upload a PDF or DOCX for line-by-line feedback and matching jobs.</span></a>
        </div>
      </section>
      <PastedJob />
      <section className="studio-card" aria-labelledby="studio-skills">
        <h2 id="studio-skills">Plan your next role</h2>
        <SkillGap />
      </section>
      <p className="studio-note">AI answers are suggestions. Check them before you use them, and only include facts that are true about you.</p>
    </main>
    <MobileTabs /><Footer />
  </div>;
}
