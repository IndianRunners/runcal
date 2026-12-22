// Shared by the popup and the toolbar badge. Talks to runcal.link and nothing else.
export const SITE = 'https://runcal.link';

// Whole days from today in India to a race day; below 0 once it has passed.
export const daysTo = (date, now = Date.now()) => Math.round((Date.parse(date) - Date.parse(new Date(now + 198e5).toISOString().slice(0, 10))) / 864e5);
export const badge = (date, now) => { const d = date ? daysTo(date, now) : -1; return d < 0 ? '' : d === 0 ? 'GO' : String(d); };

// The list, at most six hours old. With no connection, the last one seen.
export async function races() {
  const { list, at = 0 } = await chrome.storage.local.get(['list', 'at']);
  if (list && Date.now() - at < 6 * 36e5) return list;
  try {
    const r = await fetch(`${SITE}/races.json`);
    if (!r.ok) throw new Error(r.status);
    const fresh = await r.json();
    await chrome.storage.local.set({ list: fresh, at: Date.now() });
    return fresh;
  } catch { return list || null; }
}

export async function paintBadge() {
  const { mine } = await chrome.storage.local.get('mine');
  const race = mine && (await races())?.find((r) => r.slug === mine);
  await chrome.action.setBadgeBackgroundColor({ color: '#17694c' });
  await chrome.action.setBadgeTextColor({ color: '#ffffff' });
  await chrome.action.setBadgeText({ text: badge(race?.date) });
}
