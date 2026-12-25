// Proxy for Hyperliquid's free public info API, cached at Vercel's edge so many
// phones share one upstream request. Docs: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
import { fetchWithTimeout, send, query } from './_util.js';

const HL = 'https://api.hyperliquid.xyz/info';
const INTERVALS = new Set(['5m', '15m', '1h', '4h', '1d']);
const COIN = /^([a-z]{1,12}:)?[A-Za-z0-9]{1,20}$/;
const DEX = /^[a-z]{0,12}$/;

export function buildRequest(q) {
  if (q.type === 'ctx') {
    const dex = String(q.dex || '');
    if (!DEX.test(dex)) return { error: 'bad_dex' };
    return { body: dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }, ttl: 3 };
  }
  if (q.type === 'book' || q.type === 'trades') {
    const coin = String(q.coin || '');
    if (!COIN.test(coin)) return { error: 'unknown_coin' };
    return { body: q.type === 'book' ? { type: 'l2Book', coin } : { type: 'recentTrades', coin }, ttl: 2 };
  }
  if (q.type === 'candles') {
    const coin = String(q.coin || ''), interval = String(q.interval || ''), start = Number(q.start);
    if (!COIN.test(coin)) return { error: 'unknown_coin' };
    if (!INTERVALS.has(interval) || !Number.isFinite(start) || start <= 0) return { error: 'bad_request' };
    return { body: { type: 'candleSnapshot', req: { coin, interval, startTime: start, endTime: Date.now() } }, ttl: interval === '15m' ? 15 : 30 };
  }
  return { error: 'bad_request' };
}

export default async function handler(req, res) {
  const built = buildRequest(query(req));
  if (built.error) return send(res, 400, { error: built.error });
  try {
    const r = await fetchWithTimeout(HL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(built.body) });
    const text = await r.text();
    if (!r.ok) {
      const status = r.status === 422 ? 400 : r.status === 429 ? 429 : 502;
      const error = status === 400 ? 'unknown_coin' : status === 429 ? 'rate_limited' : 'upstream';
      return send(res, status, { error, upstream: r.status });
    }
    if (text === 'null') return send(res, 400, { error: 'unknown_coin' });
    // Limit cached market snapshots to their TTL, without serving stale quotes.
    return send(res, 200, text, built.ttl, 0);
  } catch (e) {
    return send(res, 502, { error: 'upstream', detail: String(e.message || e) });
  }
}
