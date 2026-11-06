/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: false,
  swcMinify: true,
  images: {
    domains: ['localhost', '127.0.0.1'],
  },
  experimental: {
    // Enable Tailwind CSS
  },
};