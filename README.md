# NAZ RADAR

A phone-first crypto futures study app. Pick a coin and it shows, in plain English, whether it's setting up for a bounce, a drop, or a wait. Below that it shows the levels, the evidence, and a paper-trade calculator.

**Study tool only. Not financial advice. It never places orders.**

## Live updates
While the page is open, the price refreshes every 5 seconds and moves the live candle on every chart; the status, coin bar, key data, swing trade, trade guide, plans and calculator results all recalculate with it. Full candles reload every minute. Open "why" sections stay open and the trade form isn't touched while you type. It pauses when the tab is in the background.

## What it shows
**Radar (home page)** for the coin you pick:
- **Search bar, + and −** at the top: type a coin to add it, − removes the selected coin.
- **Coin bar on the chart:** logo, symbol, price, 24h change, BUY / WAIT / SELL and the buyers-vs-sellers split (tap WAIT or B/S to jump to the detail).
- **Chart** with support, resistance, targets and setup-fails levels, plus the 4h / 1h / 15m / 5m trends.
- **Key data points:** price, previous close, day's range, volume, open interest, funding, market cap, supply, all-time high.
- **Buy / Wait / Sell** with one sentence explaining why, and **buyers vs sellers** from the live order book and recent trades.
- **Trade plan** and the P&L calculator, also on their own page.

**Menu pages** (each is its own page):
- **Watchlist:** your coins in a TradingView-style list (last, change, change %). Tap a coin to open it on the Radar. Same search bar, + and −, plus ✕ on each row. The **Chart** list at the bottom opens any coin's full TradingView chart.
- **Chart:** appears in the menu once you've charted a coin.
- **Trade plan:** a coin box at the top (type any coin to see its plan, even one not in your watchlist), long and short plans, the 4-hour swing trade (with its own chart) and the paper-trade P&L calculator. Pick **Short** or **Long** under "I mostly trade" to see only the swing trade for that side.

### My open trade
Already in a trade? Enter side, entry and (optionally) stop and size. The guide charts it on 4h/1h/15m with your entry, stop, the next two take-profit levels and the floor (long: price must stay above) or ceiling (short: price must stay below), shows profit/loss (%, $ and R), checks the 4h/1h/15m/5m trends against your side, and draws the most likely next path. It also says what to do with the stop (set it, move it to entry at +1R, or trail it). Saved per coin on your device. **Reset · I exited** clears it and shows **Next trade**: the better side right now (short or long) with entry, stop and targets, buttons to open that side's swing trade or fill the calculator, and a box to check another coin.

### 4-hour swing trade
- **With the 4h trend:** trend pullback. Entry in the 50–61.8% zone of the last 4h swing (snapped to an old swing level inside it), stop past the swing that started the move, TP1 at the last swing high/low, TP2 at the 1.618 extension.
- **Against the 4h trend:** break and retest. Waits for a 4h close through the last lower high (long) or higher low (short), enters on the retest, stop 1.5 average 4h candles away.
- **Sideways:** range edge to range middle and far edge.
- **1h, 15m, 5m:** a ✓/✗ check for each, and the entry trigger: once price is in the zone, a 5m close past the last 15m swing. Only then does it say ENTER NOW.
- **Scanner:** runs the rules on every coin in your watchlist, with filters.
- **News:** headlines for the selected coin and US economic events.

## Free data sources (no API keys)
| Data | Source |
| --- | --- |
| Prices, candles, funding, open interest | Hyperliquid public info API |
| 24h open-interest history (scanner squeeze check) | Binance USD-M futures (OKX as backup) |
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
- `sw.js`, `manifest.webmanifest`, icons: home-screen app.

## Checks
```
npm test
```
