import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The portal page shows two of the app's own source files in its inspector, so they must be
  // part of the deployment. Keys are route globs: the brackets of a dynamic segment are escaped.
  outputFileTracingIncludes: {
    '/\\[locale\\]/portal': ['./src/app/api/embed-token/route.ts', './src/components/portal.tsx'],
  },
  agentRules: false,
  // `next dev` serves only localhost; list other hostnames to open it from, e.g. a remote box.
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGINS?.split(','),
};

export default nextConfig;
