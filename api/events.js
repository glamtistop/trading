// High-impact US economic events (Fed, CPI, jobs...) from Forex Factory's free weekly calendar feed.
import { getJSON, send } from './_util.js';

export const URLS = [
  'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
  'https://nfs.faireconomy.media/ff_calendar_nextweek.json',
];

export function pick(rows, now = Date.now()) {
  return rows
    .filter((r) => r && r.country === 'USD' && r.impact === 'High')
    .map((r) => ({ title: r.title, t: Date.parse(r.date), forecast: r.forecast || '', previous: r.previous || '' }))
    .filter((r) => Number.isFinite(r.t) && r.t >= now - 2 * 3600e3)
    .sort((a, b) => a.t - b.t)
    .slice(0, 12);
}

export default async function handler(req, res) {
  const got = await Promise.allSettled(URLS.map((u) => getJSON(u)));
  const rows = got.filter((g) => g.status === 'fulfilled' && Array.isArray(g.value)).flatMap((g) => g.value);
  if (!rows.length) return send(res, 502, { error: 'calendar_unavailable' });
  return send(res, 200, { source: 'Forex Factory', url: 'https://www.forexfactory.com/calendar', items: pick(rows) }, 3600);
}
