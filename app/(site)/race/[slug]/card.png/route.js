// The race's share card at a fixed address, so structured data can point at it.
import { races } from '@/lib/catalog';
import Image from '../opengraph-image';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => races.map((r) => ({ slug: r.slug }));

export function GET(_req, { params }) {
  return Image({ params });
}
