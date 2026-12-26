import React from 'react';
import { ResultsPage } from './ResultsPage.jsx';
import { HomeSections } from './HomeSections.jsx';
import { HiringNow } from './HiringNow.jsx';
import { HeroBanners } from './HeroBanners.jsx';
import {HOME_ANSWER} from './homeFaq.js';

// The hydrated home page replaces the prerendered SEO block, so the keyword H1 and the
// crawlable link to the indexable /jobs/ hub have to live here too.

export function LandingPage({ mobileArtwork = false }) {
  return <ResultsPage heroIntro={<HeroBanners mobileArtwork={mobileArtwork} />} afterSearch={<HiringNow />} afterDashboard={<HomeSections answer={HOME_ANSWER} />} />;
}
