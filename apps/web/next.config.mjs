import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Mitigate GHSA-9g9p DoS via the built-in Image Optimizer (no remotePatterns
  // are configured, but disable optimization entirely to remove the attack surface).
  images: { unoptimized: true },
  // Baseline security headers (HSTS/CSP applied at the reverse proxy in prod).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  webpack: (config) => {
    // face-api.js/tfjs ship Node-only code paths (fs, encoding, path) that are
    // never executed in the browser. Stub them so client bundles compile.
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      crypto: false,
      encoding: false,
    };
    return config;
  },
};

export default withBundleAnalyzer(nextConfig);
