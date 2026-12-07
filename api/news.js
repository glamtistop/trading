// Headlines from free public RSS feeds, filtered to the coin you're looking at.
import { fetchWithTimeout, send, query } from './_util.js';

export const FEEDS = [
  { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { name: 'Decrypt', url: 'https://decrypt.co/feed' },
];

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .trim();

export function parseRss(xml, source) {
  const items = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const block = m[0];
    const tag = (name) => { const x = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`)); return x ? decode(x[1]) : ''; };
    const title = tag('title'), link = tag('link') || tag('guid'), t = Date.parse(tag('pubDate'));
    if (!title || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, url: link, source, t: Number.isFinite(t) ? t : null, text: tag('description').slice(0, 400) });
  }
  return items;
}

export function filterItems(items, terms) {
  if (!terms.length) return items;
  const re = new RegExp(`\\b(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
  return items.filter((x) => re.test(x.title) || re.test(x.text));
}

export default async function handler(req, res) {
  const q = query(req);
  const terms = String(q.terms || '').split(',').map((s) => s.trim()).filter((s) => s.length >= 2 && s.length <= 30).slice(0, 5);
  const results = await Promise.allSettled(FEEDS.map(async (f) => {
    const r = await fetchWithTimeout(f.url, { headers: { accept: 'application/rss+xml, application/xml, text/xml' } });
    if (!r.ok) throw new Error(`${f.name} HTTP ${r.status}`);
    return parseRss(await r.text(), f.name);
  }));
  const all = results.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value);
  if (!all.length) return send(res, 502, { error: 'feeds_unavailable' });
  const seen = new Set();
  const uniq = all.filter((x) => (seen.has(x.url) ? false : seen.add(x.url))).sort((a, b) => (b.t || 0) - (a.t || 0));
  const matched = filterItems(uniq, terms);
  const out = (matched.length ? matched : uniq).slice(0, 10).map(({ text, ...x }) => x);
  return send(res, 200, { matched: matched.length > 0, sources: FEEDS.map((f) => f.name), items: out }, 600);
}
