'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// One read of the cached aggregate, used by the whole feed. Returns
// { slug: { total, byCity: { city: n } } }.
export function useAllCounts() {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase
      .from('race_city_counts')
      .select('race_slug, city, going')
      .then(({ data }) => {
        if (!alive || !data) return;
        const next = {};
        for (const row of data) {
          const entry = next[row.race_slug] || { total: 0, byCity: {} };
          entry.total += row.going;
          entry.byCity[row.city] = (entry.byCity[row.city] || 0) + row.going;
          next[row.race_slug] = entry;
        }
        setCounts(next);
      });
    return () => { alive = false; };
  }, []);
  return counts;
}

export function useRaceCounts(slug) {
  const [state, setState] = useState({ total: 0, byCity: {}, people: [] });
  useEffect(() => {
    if (!supabase || !slug) return;
    let alive = true;
    const load = () => Promise.all([
      supabase.from('race_city_counts').select('city, going').eq('race_slug', slug),
      supabase.from('race_people').select('display_name, city').eq('race_slug', slug).limit(60),
    ]);
    load().then(([counts, people]) => {
      if (!alive) return;
      const byCity = {};
      let total = 0;
      for (const row of counts.data || []) {
        byCity[row.city] = (byCity[row.city] || 0) + row.going;
        total += row.going;
      }
      setState({ total, byCity, people: people.data || [] });
    });
    const onRsvp = () => { load().then(([counts, people]) => {
      if (!alive) return;
      const byCity = {};
      let total = 0;
      for (const row of counts.data || []) {
        byCity[row.city] = (byCity[row.city] || 0) + row.going;
        total += row.going;
      }
      setState({ total, byCity, people: people.data || [] });
    }); };
    window.addEventListener('runcal:rsvp', onRsvp);
    return () => { alive = false; window.removeEventListener('runcal:rsvp', onRsvp); };
  }, [slug]);
  return state;
}
