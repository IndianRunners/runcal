import { SITE } from '@/lib/catalog';
import { SEARCH, AI, BLOCKED, PRIVATE } from '@/lib/bots';

export const dynamic = 'force-static';

export default function robots() {
  return {
    rules: [
      { userAgent: SEARCH, allow: '/', disallow: PRIVATE },
      { userAgent: AI, allow: '/', disallow: PRIVATE },
      { userAgent: BLOCKED, disallow: '/' },
      // Everyone else: the public site, gently.
      { userAgent: '*', allow: '/', disallow: PRIVATE, crawlDelay: 5 },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
