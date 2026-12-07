# Setup Desk

A phone-first crypto futures study app. Pick a coin and it shows, in plain English, whether it's setting up for a bounce, a drop, or a wait. Below that it shows the levels, the evidence, and a paper-trade calculator.

**Study tool only. Not financial advice. It never places orders.**

## What it shows
- **Status:** BULLISH SETUP / BEARISH SETUP / WAIT, with one sentence explaining why.
- **Bullish and bearish cards:** confirm price, next target, invalidation, room to target ($ and %), reward-to-risk, and a "target too close" flag. Each card is labeled Watching / Confirmed / Invalidated and has a checklist of close, volume and retest.
- **Three timeframes:** 4h trend, 1h setup, 15m timing, and a chart with the levels drawn on it.
- **Positioning:** funding, open-interest change, the long/short ratio, and a plain-English reading.
- **Strength vs Bitcoin**, **news** and **US economic events**.
- **P&L calculator:** size, margin, estimated liquidation, and net gain or loss after fees, slippage and funding.
- **Historical results:** about 83 days of 1h candles, scored on a held-out window. It says "Insufficient history" under 30 examples.
- **Scanner** with filters, and **alerts** (candle close or confirmed retest) that fire while the page is open.

## Free data sources (no API keys)
| Data | Source |
| --- | --- |
| Prices, candles, funding, open interest | Hyperliquid public info API |
| 24h open-interest history, long/short ratio | Binance USD-M futures (OKX as backup) |
| Headlines | CoinDesk, Cointelegraph, Decrypt RSS |
| Economic events | Forex Factory weekly calendar feed |

Not available from free sources, so the app doesn't guess: liquidation heatmaps (it links to CoinGlass), token unlocks, exchange listings. Prices are Hyperliquid's; BYDFi's can differ slightly.

## Deploy on Vercel (free Hobby plan)
1. In Vercel, choose **Add New → Project**, then import `glamtistop/trading`.
2. Framework preset: **Other**. Leave the build command empty. Click **Deploy**.
3. Open the `.vercel.app` link on your phone. In Safari, tap **Share → Add to Home Screen**.

`vercel.json` runs the server routes in Frankfurt (`fra1`), because Binance blocks US servers.

## Files
- `index.html`: the whole app (rules engine, UI, chart).
- `api/hl.js`: cached proxy for Hyperliquid. If it's unreachable, the page calls Hyperliquid directly.
- `api/oi.js`, `api/news.js`, `api/events.js`: the other free sources.
- `sw.js`, `manifest.webmanifest`, icons: home-screen app and notifications.

## Checks
```
npm test
```
