import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

// Every crawler is welcome, including the answer-engine bots. There is no
// private or admin route in this app, so nothing is disallowed.
const CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-User',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'meta-externalagent',
  'cohere-ai',
  'YouBot',
  'Diffbot',
  'Googlebot',
  'Bingbot',
  'DuckDuckBot',
];

export default function robots() {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      ...CRAWLERS.map((bot) => ({ userAgent: bot, allow: '/' })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
