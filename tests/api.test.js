import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest } from '../api/hl.js';
import { parseRss, filterItems } from '../api/news.js';
import { pick } from '../api/events.js';
import hl from '../api/hl.js';
import oi from '../api/oi.js';

function mockRes() {
  const r = { headers: {}, statusCode: 0, body: '' };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (b) => { r.body = b; };
  return r;
}
function withFetch(fn, impl) {
  const orig = globalThis.fetch; globalThis.fetch = impl;
  return fn().finally(() => { globalThis.fetch = orig; });
}

test('hl: builds candle and context requests, rejects bad input', () => {
  const c = buildRequest({ type: 'candles', coin: 'xyz:GOLD', interval: '1h', start: '1700000000000' });
  assert.equal(c.body.type, 'candleSnapshot');
  assert.equal(c.body.req.coin, 'xyz:GOLD');
  assert.deepEqual(buildRequest({ type: 'ctx', dex: '' }).body, { type: 'metaAndAssetCtxs' });
  assert.deepEqual(buildRequest({ type: 'ctx', dex: 'xyz' }).body, { type: 'metaAndAssetCtxs', dex: 'xyz' });
  assert.equal(buildRequest({ type: 'candles', coin: 'BTC; drop', interval: '1h', start: 1 }).error, 'unknown_coin');
  assert.equal(buildRequest({ type: 'candles', coin: 'BTC', interval: '2m', start: 1 }).error, 'bad_request');
  assert.equal(buildRequest({ type: 'candles', coin: 'BTC', interval: '5m', start: 1 }).body.req.interval, '5m');
  assert.deepEqual(buildRequest({ type: 'book', coin: 'SOL' }).body, { type: 'l2Book', coin: 'SOL' });
  assert.deepEqual(buildRequest({ type: 'trades', coin: 'SOL' }).body, { type: 'recentTrades', coin: 'SOL' });
  assert.equal(buildRequest({ type: 'book', coin: '../x' }).error, 'unknown_coin');
  assert.equal(buildRequest({ type: 'userState' }).error, 'bad_request');
});

test('hl: passes data through with an edge cache header; null means unknown coin', async () => {
  await withFetch(async () => {
    const res = mockRes();
    await hl({ query: { type: 'ctx' } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['cache-control'], /s-maxage=3/);
    assert.match(res.headers["cache-control"], /stale-while-revalidate=0/);
  }, async () => new Response('[{"universe":[]},[]]', { status: 200 }));
  await withFetch(async () => {
    const res = mockRes();
    await hl({ query: { type: 'candles', coin: 'NOPE', interval: '1h', start: 1 } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'unknown_coin');
  }, async () => new Response('null', { status: 200 }));
});

test('oi: Binance first, OKX fallback, 404 when neither lists it', async () => {
  await withFetch(async () => {
    const res = mockRes(); await oi({ query: { coin: 'sol' } }, res);
    const j = JSON.parse(res.body);
    assert.equal(res.statusCode, 200); assert.equal(j.source, 'Binance USD-M futures');
    assert.equal(j.history.length, 2); assert.equal(Math.round(j.longShort.longPct), 62);
  }, async (url) => String(url).includes('openInterestHist')
    ? new Response(JSON.stringify([{ timestamp: 1, sumOpenInterestValue: '100' }, { timestamp: 2, sumOpenInterestValue: '110' }]))
    : new Response(JSON.stringify([{ longAccount: '0.62', timestamp: 2 }])));
  await withFetch(async () => {
    const res = mockRes(); await oi({ query: { coin: 'SOL' } }, res);
    const j = JSON.parse(res.body);
    assert.equal(j.source, 'OKX perpetual swaps'); assert.equal(j.history[0].t, 1);
  }, async (url) => String(url).includes('binance') ? new Response('', { status: 451 })
    : new Response(JSON.stringify({ data: [['2', '1', '1', '120'], ['1', '1', '1', '100']] })));
  await withFetch(async () => {
    const res = mockRes(); await oi({ query: { coin: 'ZZZ' } }, res);
    assert.equal(res.statusCode, 404);
  }, async () => new Response('', { status: 400 }));
});

test('news: parses RSS with CDATA and entities, filters by coin', () => {
  const xml = `<rss><channel>
    <item><title><![CDATA[Solana &amp; friends rally]]></title><link>https://a.com/1</link><pubDate>Sun, 06 Dec 2026 20:00:00 GMT</pubDate></item>
    <item><title>Bitcoin dips</title><link>https://a.com/2</link><pubDate>Sun, 06 Dec 2026 21:00:00 GMT</pubDate></item>
    <item><title>Bad link</title><link>javascript:alert(1)</link></item>
  </channel></rss>`;
  const items = parseRss(xml, 'Test');
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Solana & friends rally');
  assert.equal(filterItems(items, ['SOL', 'Solana']).length, 1);
  assert.equal(filterItems(items, ['SOLANAX']).length, 0);
});

test('events: keeps upcoming high-impact USD events only, sorted', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  const rows = [
    { title: 'CPI m/m', country: 'USD', impact: 'High', date: '2026-12-10T08:30:00-05:00' },
    { title: 'FOMC Statement', country: 'USD', impact: 'High', date: '2026-12-09T14:00:00-05:00' },
    { title: 'Old', country: 'USD', impact: 'High', date: '2026-12-01T08:30:00-05:00' },
    { title: 'ECB', country: 'EUR', impact: 'High', date: '2026-12-09T08:00:00-05:00' },
    { title: 'Minor', country: 'USD', impact: 'Low', date: '2026-12-09T08:00:00-05:00' },
  ];
  assert.deepEqual(pick(rows, now).map((r) => r.title), ['FOMC Statement', 'CPI m/m']);
});

import stats, { cgSymbol, pickTop } from '../api/stats.js';
test('stats: maps Hyperliquid symbols and keeps the largest coin per symbol', async () => {
  assert.equal(cgSymbol('kPEPE'), 'PEPE');
  assert.equal(cgSymbol('xyz:GOLD'), 'GOLD');
  assert.equal(cgSymbol('BTC'), 'BTC');
  const t = pickTop([{ symbol: 'sol', name: 'Fake', market_cap: 5 }, { symbol: 'sol', name: 'Solana', market_cap: 9e10, image: 'https://x/sol.png' }]);
  assert.equal(t.SOL.name, 'Solana');
  await withFetch(async () => {
    const res = mockRes(); await stats({ query: { syms: 'BTC,kPEPE' } }, res);
    const j = JSON.parse(res.body);
    assert.equal(res.statusCode, 200); assert.equal(j.coins.BTC.mcap, 1); assert.match(res.headers['cache-control'], /s-maxage=600/);
  }, async (url) => { assert.match(String(url), /symbols=btc,pepe/); return new Response(JSON.stringify([{ symbol: 'btc', name: 'Bitcoin', market_cap: 1 }])); });
});

test('hl: upstream failures do not masquerade as missing coins', async () => {
  for (const [status,expected,code] of [[500,502,'upstream'],[429,429,'rate_limited'],[422,400,'unknown_coin']]) {
    await withFetch(async () => {
      const res = mockRes();
      await hl({query:{type:'ctx'}},res);
      assert.equal(res.statusCode,expected);
      assert.equal(JSON.parse(res.body).error,code);
      assert.equal(res.headers['cache-control'],'no-store');
    }, async () => new Response('{}',{status}));
  }
});
