import '../src/globals.css';
import type { AppProps } from 'next/app';
import { Inter } from 'next/font/google';
import { I18nProvider } from '../lib/i18n';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ConsentBanner from '../components/ConsentBanner';
import AttributionTracker from '../components/AttributionTracker';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export default function App({ Component, pageProps }: AppProps) {
  return (
    <I18nProvider>
      <div className={inter.variable}>
        <AttributionTracker />
        <Navbar />
        <Component {...pageProps} />
        <Footer />
        <ConsentBanner />
      </div>
    </I18nProvider>
  );
}