'use client';

import Link from 'next/link';
import { cities } from '@/lib/data';
import { useApp } from '@/components/AppState';
import AuthBar from '@/components/AuthBar';

export default function Header() {
  const { city, setCity } = useApp();

  return (
    <header className="site-head">
      <div className="shell">
        <Link href="/" className="brand" aria-label="RunCal home">
          RunCal<i>.</i>
        </Link>
        <div className="head-right">
        <AuthBar />
        <label className="citypick" title="Your city decides who counts as near you">
          <span className="dot" aria-hidden="true" />
          <select value={city} onChange={(event) => setCity(event.target.value)} aria-label="Your city">
            {cities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        </div>
      </div>
    </header>
  );
}
