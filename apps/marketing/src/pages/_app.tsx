import '../src/globals.css';
import type { AppProps } from 'next/app';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ConsentBanner from '../components/ConsentBanner';
import AttributionTracker from '../components/AttributionTracker';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <AttributionTracker />
      <Navbar />
      <Component {...pageProps} />
      <Footer />
      <ConsentBanner />
    </>
  );
}