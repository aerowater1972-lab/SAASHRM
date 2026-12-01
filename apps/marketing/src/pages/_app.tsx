import '../src/globals.css';
import type { AppProps } from 'next/app';
import { I18nProvider } from '../lib/i18n';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ConsentBanner from '../components/ConsentBanner';
import AttributionTracker from '../components/AttributionTracker';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <I18nProvider>
      <AttributionTracker />
      <Navbar />
      <Component {...pageProps} />
      <Footer />
      <ConsentBanner />
    </I18nProvider>
  );
}