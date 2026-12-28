import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    // Same value in the client bundle and /api/version, so an open tab can tell it is out of date.
    NEXT_PUBLIC_APP_BUILD: process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || '',
  },
  async redirects() {
    return [
      { source: '/guides', destination: '/travel-guides', permanent: true },
      // Excludes dots so files in public/guides stay reachable.
      { source: '/guides/:slug([a-zA-Z0-9_-]+)', destination: '/travel-guides/:slug', permanent: true },
    ];
  },
  // Ensure static files in /public are served correctly
  // This prevents Next.js from trying to process them as routes
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
          {
            key: 'Content-Type',
            value: 'application/manifest+json',
          },
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
        ],
      },
    ];
  },
};

export default nextConfig;

