// Who may crawl RunCal.
//
// Search engines used in India, and the AI assistants that answer runners'
// questions with a link back, are welcome everywhere public. Bing's index also
// feeds DuckDuckGo, Ecosia and Yahoo; IndexNow (scripts/indexnow.mjs) pings
// Bing, Yandex, Seznam and Naver directly.
export const SEARCH = [
  'Googlebot', 'Googlebot-Image', 'Storebot-Google', 'Google-InspectionTool', 'GoogleOther',
  'Bingbot', 'BingPreview', 'msnbot', 'DuckDuckBot', 'DuckDuckGo-Favicons-Bot', 'Slurp',
  'YandexBot', 'YandexImages', 'Applebot', 'Yeti', 'SeznamBot', 'PetalBot', 'Qwantbot',
  'MojeekBot', 'Baiduspider', 'coccocbot', 'Exabot',
];

export const AI = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot',
  'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Amazonbot',
  'Meta-ExternalAgent', 'Meta-ExternalFetcher', 'DuckAssistBot', 'MistralAI-User', 'cohere-ai',
  'YouBot', 'CCBot',
];

// SEO scrapers, bulk dataset collectors and bots known to ignore crawl limits.
// robots.txt asks them to stay out; vercel.json turns them away at the edge.
export const BLOCKED = [
  'Bytespider', 'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'BLEXBot', 'DataForSeoBot',
  'serpstatbot', 'MegaIndex', 'Barkrowler', 'ZoominfoBot', 'SeekportBot', 'magpie-crawler',
  'omgili', 'Diffbot', 'ImagesiftBot', 'img2dataset', 'Timpibot', 'VelenPublicWebCrawler',
  'Webzio-Extended', 'AwarioBot', 'Scrapy', 'HTTrack', 'PanguBot', 'Kangaroo Bot',
];

export const PRIVATE = ['/admin/', '/account/', '/unsubscribe/', '/widget/', '/trap/'];
