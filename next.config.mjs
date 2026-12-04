/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // A second dev server (e.g. a test-mode preview) can build into its own folder so it never
  // overwrites the main server's .next cache: NEXT_DIST_DIR=.next-preview
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
