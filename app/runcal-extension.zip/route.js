// The extension/ folder as one download, packed at build so it is never behind the code.
import { readdir, readFile } from 'node:fs/promises';
import { zipOf } from '@/lib/wrap';

export const dynamic = 'force-static';

export async function GET() {
  const names = (await readdir('extension')).sort();
  const files = await Promise.all([...names.map((n) => [n, `extension/${n}`]), ['icon.png', 'public/icon-192.png']]
    .map(async ([n, path]) => ({ name: `runcal-extension/${n}`, bytes: new Uint8Array(await readFile(path)) })));
  return new Response(zipOf(files), { headers: { 'Content-Type': 'application/zip' } });
}
