/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // The stylesheet is small: put it in the page so first paint needs one request
  // and a dropped connection can never leave the page unstyled.
  experimental: { inlineCss: true },
};
export default nextConfig;
