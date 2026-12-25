// Shared helpers for the serverless routes. Free, keyless upstreams only.
export const UA = 'Mozilla/5.0 (compatible; SetupDesk/1.0; +https://github.com/glamtistop/trading)';

export async function fetchWithTimeout(url, opts = {}, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...opts, headers: { 'user-agent': UA, ...(opts.headers || {}) }, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function getJSON(url, opts, ms) {
  const r = await fetchWithTimeout(url, opts, ms);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export function send(res, status, body, cacheSeconds = 0, staleSeconds = cacheSeconds * 4) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (cacheSeconds > 0 && status === 200) {
    res.setHeader('Cache-Control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${staleSeconds}`);
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.statusCode = status;
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

export const query = (req) => req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
