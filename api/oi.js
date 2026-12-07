// Open-interest history (last 24h) and the account long/short ratio.
// Hyperliquid's public API has no OI history, so this reads Binance USD-M futures
// (the largest futures market) and falls back to OKX. Both are free and keyless.
// Binance blocks US IPs, so vercel.json runs functions in Frankfurt (fra1).
import { getJSON, send, query } from './_util.js';

export async function fromBinance(coin) {
  const s = `${coin}USDT`;
  const [h, ls] = await Promise.all([
    getJSON(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${s}&period=1h&limit=25`),
    getJSON(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${s}&period=1h&limit=1`).catch(() => null),
  ]);
  if (!Array.isArray(h) || h.length < 2) throw new Error('no data');
  return {
    source: 'Binance USD-M futures',
    url: `https://www.binance.com/en/futures/${s}`,
    history: h.map((x) => ({ t: +x.timestamp, oiUsd: +x.sumOpenInterestValue })).sort((a, b) => a.t - b.t),
    longShort: Array.isArray(ls) && ls[0] ? { longPct: +ls[0].longAccount * 100, t: +ls[0].timestamp } : null,
  };
}

export async function fromOkx(coin) {
  const d = await getJSON(`https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=${coin}-USDT-SWAP&period=1H&limit=25`);
  if (!d || !Array.isArray(d.data) || d.data.length < 2) throw new Error('no data');
  return {
    source: 'OKX perpetual swaps',
    url: `https://www.okx.com/trade-swap/${coin.toLowerCase()}-usdt-swap`,
    history: d.data.map((r) => ({ t: +r[0], oiUsd: +r[3] })).sort((a, b) => a.t - b.t),
    longShort: null,
  };
}

export default async function handler(req, res) {
  const coin = String(query(req).coin || '').toUpperCase();
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return send(res, 400, { error: 'bad_coin' });
  const tried = [];
  for (const src of [fromBinance, fromOkx]) {
    try {
      return send(res, 200, await src(coin), 300);
    } catch (e) {
      tried.push(`${src.name}: ${e.message}`);
    }
  }
  return send(res, 404, { error: 'not_listed', tried });
}
