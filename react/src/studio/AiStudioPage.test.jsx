import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PastedJob } from './AiStudioPage.jsx';

describe('AI Studio pasted job', () => {
  it('needs a title and a real description, then passes the job to the tools as standalone', () => {
    let got = null;
    const Tools = (props) => { got = props; return <p>tools ready</p>; };
    render(<PastedJob Tools={Tools} />);
    const button = screen.getByRole('button', { name: 'Use this job' });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'Data Analyst' } });
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'short' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'x'.repeat(250) } });
    fireEvent.click(button);
    expect(screen.getByText('tools ready')).toBeTruthy();
    expect(got.standalone).toBe(true);
    expect(got.job.job_title).toBe('Data Analyst');
    expect(got.job.job_description.length).toBe(250);
  });
});
