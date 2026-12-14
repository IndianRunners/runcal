export const dynamic = 'force-static';
export default function manifest() {
  return {
    name: 'RunCal: Indian race calendar', short_name: 'RunCal', start_url: '/', display: 'standalone',
    background_color: '#f6f5f1', theme_color: '#df4f25', lang: 'en-IN',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
