// What the account page shows, and which extra pets are in: kept on this device. On until turned off, but for a few.
export const DASH_KEY = 'runcal:dash'; // also the event sent when it changes
const OFF = new Set(['t_year', 'zed', 'mitthu']);
export const dashOn = (dash, k) => (OFF.has(k) ? dash[k] === true : dash[k] !== false);
