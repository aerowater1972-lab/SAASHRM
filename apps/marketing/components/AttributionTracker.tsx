import { useEffect } from 'react';

export default function AttributionTracker() {
  useEffect(() => {
    // Save UTM parameters and referrer to first-party cookie
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source');
    const utmMedium = params.get('utm_medium');
    const utmCampaign = params.get('utm_campaign');
    const utmContent = params.get('utm_content');
    const utmTerm = params.get('utm_term');
    const referrer = document.referrer;

    // Save to cookie (first-party, 30 days)
    const cookieData = {
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      referrer,
      landingPage: window.location.pathname,
      timestamp: new Date().toISOString(),
    };

    // Only save if not already saved
    if (!localStorage.getItem('attribution')) {
      localStorage.setItem('attribution', JSON.stringify(cookieData));
    }
  }, []);

  return null;
}