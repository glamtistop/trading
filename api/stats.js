// Coin icon, market cap, supply and all-time high from CoinGecko's free public API.
// Cached for 10 minutes at the edge so the free rate limit is never an issue.
import { getJSON, send, query } from './_util.js';

// Hyperliquid lists some coins per 1,000 units (kPEPE, kBONK); CoinGecko uses the plain symbol.
export const cgSymbol = (s) => String(s).replace(/^[a-z]+:/, '').replace(/^k(?=[A-Z])/, '').toUpperCase();

export function pickTop(rows) {
  const out = {};
  for (const r of rows || []) {
    const k = String(r.symbol || '').toUpperCase();
    if (!k || (out[k] && (out[k].mcap || 0) >= (r.market_cap || 0))) continue;
    out[k] = {
      name: r.name, image: r.image, rank: r.market_cap_rank, mcap: r.market_cap, fdv: r.fully_diluted_valuation,
      circ: r.circulating_supply, total: r.total_supply, max: r.max_supply, ath: r.ath, athDate: r.ath_date, vol: r.total_volume,
    };
  }
  return out;
}

export default async function handler(req, res) {
  const syms = [...new Set(String(query(req).syms || '').split(',').map(cgSymbol).filter((s) => /^[A-Z0-9]{1,15}$/.test(s)))].slice(0, 25);
  if (!syms.length) return send(res, 400, { error: 'bad_request' });
  try {
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=${syms.map((s) => s.toLowerCase()).join(',')}&include_tokens=top&per_page=250`;
    const rows = await getJSON(url, { headers: { accept: 'application/json' } });
    if (!Array.isArray(rows)) throw new Error('format');
    return send(res, 200, { source: 'CoinGecko', coins: pickTop(rows) }, 600);
  } catch (e) {
    return send(res, 502, { error: 'stats_unavailable', detail: String(e.message || e) });
  }
}
