export function km(label) {
  const m = /^(\d+(?:\.\d+)?)K$/.exec(label);
  return m ? Number(m[1]) : null;
}

export const BUCKETS = [
  { slug: 'ultra', name: 'Ultra', title: 'Ultramarathons', test: (k) => k > 42.2 },
  { slug: 'marathon', name: 'Marathon', title: 'Marathons', test: (k) => k === 42.2 },
  { slug: 'half-marathon', name: 'Half', title: 'Half marathons', test: (k) => k === 21.1 },
  { slug: '10k', name: '10K', title: '10K races', test: (k) => k === 10 },
  { slug: '5k', name: '5K', title: '5K runs', test: (k) => k === 5 },
];

export function bucketsOf(distances) {
  const ks = distances.map(km).filter((k) => k !== null);
  return BUCKETS.filter((b) => ks.some(b.test)).map((b) => b.slug);
}

export function priceFrom(prices) {
  const vals = Object.values(prices || {}).filter((v) => typeof v === 'number');
  return vals.length ? Math.min(...vals) : null;
}

export const inr = (n) => '₹' + n.toLocaleString('en-IN');
