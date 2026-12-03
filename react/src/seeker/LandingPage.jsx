import React from 'react';
import { ResultsPage } from './ResultsPage.jsx';
import { HomeSections } from './HomeSections.jsx';
import { HiringNow } from './HiringNow.jsx';

// The hydrated home page replaces the prerendered SEO block, so the keyword H1 and the
// crawlable link to the indexable /jobs/ hub have to live here too.
const introLinks = <p className="dashboard-intro-links"><a href="/jobs/">Browse jobs by state and city →</a></p>;

export function LandingPage() {
  return <ResultsPage heading="Free AI job search and ATS resume score" introLinks={introLinks} afterSearch={<HiringNow />} afterDashboard={<HomeSections />} />;
}
