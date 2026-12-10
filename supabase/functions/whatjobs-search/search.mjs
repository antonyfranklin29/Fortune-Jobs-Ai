import { cleanText, mapPartnerJobs } from '../_shared/live-job-partner.mjs';

// WhatJobs sends "0.000000 - 0.000000" when a job has no pay range; show no salary instead of zeros.
export function cleanSalary(value) {
  const text = cleanText(value, 120);
  return /[1-9]/.test(text) ? text : '';
}

export function whatJobsListings(payload) {
  return mapPartnerJobs(payload?.data, row => ({
    title: cleanText(row.title, 300),
    company: cleanText(row.company, 200),
    location: cleanText(row.location, 200),
    date: cleanText(row.age, 100),
    salary: cleanSalary(row.salary),
    description: cleanText(row.snippet, 400),
    url: typeof row.url === 'string' ? row.url : '',
  }));
}

export async function searchWhatJobs({ key, q, location, page, ip, userAgent, fetchImpl, signal }) {
  if (!/^\d+$/.test(key)) throw new Error('Source unavailable');
  const url = new URL('https://api.whatjobs.com/api/v1/jobs.json');
  url.search = new URLSearchParams({
    publisher: key, user_ip: ip, user_agent: userAgent, keyword: q,
    location, limit: '20', page: String(page),
  }).toString();
  if (location) url.searchParams.set('radius', '25');
  // The API answers through a same-host redirect, so follow it but only accept a final response from api.whatjobs.com.
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    redirect: 'follow',
    signal,
  });
  if (!response.ok) throw new Error('Source unavailable');
  if (response.url && new URL(response.url).host !== 'api.whatjobs.com') throw new Error('Source unavailable');
  const payload = await response.json();
  if (!Array.isArray(payload?.data)) throw new Error('Invalid source response');
  return whatJobsListings(payload);
}
