import { RETINA_ART } from './retinaAssets.js';

export const HERO_SLIDES = [
  { style: 'search', label: 'Find your next role', first: 'Find your', second: 'next role.', description: 'Search by role and location.', action: 'Browse jobs →', href: '/jobs/', ...RETINA_ART[0] },
  { style: 'resume', label: 'Free ATS score', first: 'Give your resume', second: 'a clearer start.', description: 'Free ATS readiness check.', action: 'Check your resume →', href: './resume-search.html', ...RETINA_ART[1] },
  { style: 'match', label: 'Resume match', first: 'See the fit.', second: 'Know the gaps.', description: 'Compare your stated skills with a listing.', action: 'Explore job matching →', href: './resume-search.html', ...RETINA_ART[2] },
  { style: 'tracker', label: 'Application tracker', first: 'Every next step.', second: 'One clear view.', description: 'Keep your applications organized.', action: 'Open your tracker →', href: './application-tracker.html', ...RETINA_ART[3] },
  { style: 'saved', label: 'Saved jobs', first: 'Good finds.', second: 'Worth keeping.', description: 'Build your job shortlist.', action: 'View saved jobs →', href: './profile.html#saved', ...RETINA_ART[4] },
  { style: 'workspace', label: 'Remote jobs', first: 'Your workday.', second: 'Your setting.', description: 'Remote · Hybrid · On-site', action: 'Browse remote jobs →', href: '/jobs/remote/', ...RETINA_ART[5] },
  { style: 'graduate', label: 'Entry-level search', first: 'Your first role', second: 'starts here.', description: 'Explore entry-level listings.', action: 'Find entry-level jobs →', href: '/jobs/entry-level/', ...RETINA_ART[6] },
  { style: 'visa', label: 'Visa and OPT mentions', first: 'Explore visa &', second: 'OPT mentions.', description: 'Check eligibility with each employer.', action: 'Explore the filter →', href: './results.html?mode=quick&country=us&sponsorship=opt_friendly', ...RETINA_ART[7] },
  { style: 'salary', label: 'Listed pay', first: 'Clearer pay details.', second: 'Better decisions.', description: 'When salary is listed.', action: 'Explore listed pay →', href: './results.html?mode=quick&country=us&salary=listed', ...RETINA_ART[8] },
  { style: 'coach', label: 'Fortune AI Coach', first: 'Meet your', second: 'Fortune AI Coach.', description: 'Guidance for your resume and job search.', action: 'Explore AI tools →', href: './resume-search.html', ...RETINA_ART[9] },
];

