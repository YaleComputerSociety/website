/** @type {import('next').NextConfig} */

async function loadConfig() {
  const withBundleAnalyzer = (await import('@next/bundle-analyzer')).default({
    enabled: process.env.ANALYZE === 'true',
  });

  return withBundleAnalyzer({
    // reactStrictMode: true,
    eslint: {
      ignoreDuringBuilds: true,
    },
    experimental: {
      // Next 14's bundler can't parse the undici version @vercel/blob ships with,
      // so the server loads both straight from node_modules.
      serverComponentsExternalPackages: ['@vercel/blob', 'undici'],
    },
  });
}

export default loadConfig();
