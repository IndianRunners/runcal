import { paintBadge } from './races.js';

// Hourly, so the count turns over soon after midnight and follows a moved date.
const start = () => { chrome.alarms.create('badge', { periodInMinutes: 60 }); paintBadge(); };
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);
chrome.alarms.onAlarm.addListener(paintBadge);
