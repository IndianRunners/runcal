export const dynamic = 'force-static';
export default function manifest() {
  return {
    name: 'RunCal: Indian race calendar', short_name: 'RunCal', start_url: '/', display: 'standalone',
    background_color: '#f6f5f1', theme_color: '#f6f5f1', lang: 'en-IN',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [{ name: 'Connect', url: '/connect/' }, { name: 'Daily runs', url: '/runs/' }, { name: 'Add a run', url: '/runs/?tab=mine' }],
  };
}
