# NAZ RADAR

A phone-first crypto futures study app. Pick a coin and it shows, in plain English, whether it's setting up for a bounce, a drop, or a wait. Below that it shows the levels, the evidence, and a paper-trade calculator.

**Study tool only. Not financial advice. It never places orders.**

## Live updates
While the page is open, the price refreshes every 5 seconds and moves the live candle on every chart; the status, coin bar, key data, swing trade, trade guide, plans and calculator results all recalculate with it. Full candles reload every minute. Open "why" sections stay open and the trade form isn't touched while you type. It pauses when the tab is in the background. Live mark ticks only update the chart's open candle. At an interval boundary the app requests a fresh snapshot and waits for the completed bar. If the latest close is missing, the quote fails, or the coin changes, the app hides the affected market view and plan until data returns. Retry is available on Radar and Plan. A missing order book clears the split. Unsubmitted guide edits stay in memory per coin until the page reloads.

## Strict signals (default)

Radar, Plan and Scan share the same decision. Tap the Strict strip below the levels to see why a setup passed or is waiting. Under Settings, turn off Strict signals to compare the Classic rules described below. The preference stays on this device.

- Strict starts with the Classic result and never upgrades WAIT. A higher low alone remains a watch condition. A volume-qualified break must have a successful retest in one of the last two completed 1h candles. The 4h, 1h and 15m trends must all point the same way.
- The latest completed 5m close must be on the breakout side within 0.3% of the level. Missing 5m evidence since the retest, a lost level or a touched stop or target after confirmation blocks the call.
- The reference stop is the farther of the scenario stop and 0.1% beyond the retest wick. The first confirmed swing beyond the break must offer at least 2R after 0.06% fees and 0.02% slippage per side. A projected target never qualifies. These fixed screening assumptions exclude funding. The paper calculator separately uses its own editable assumptions.
- A qualified call shows the 5m close time, reference entry, stop and target. Plan → Check signal in calculator copies the reference prices. A live mark can differ from the last close. A scan is a snapshot. Rescan for updated prices and decisions.
- Strict labels a separate 4h swing trigger as a study scenario. Only Classic can display ENTER NOW. Both modes are unbacktested.

## Reading the Classic signal
The strip above the chart shows the short and long break levels, their current stages, and the next 1h close in Pacific Time. Tap BUY, WAIT or SELL for the closed-candle evidence. Tap the B/S bar for resting order value and a separate breakdown of executed trades. The order book does not trigger a signal.

A swing must be strictly higher or lower than both candles on each side. Confirmation requires the second following candle to close. For a breakout or breakdown the 1h close must cross the confirmed 4h level on at least 1.5 times the prior 20 candles’ average volume. A light crossing must reset before another attempt. A later retest must reach within 0.3% and finish on the breakout side. A 1h close back to or through the level cancels confirmation. A fresh 4h higher-low turn can independently confirm a long only if the pullback low stayed strictly above the prior swing low. Conflicting signals produce WAIT. These rules have not been backtested.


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
Already in a trade? Enter side, entry and (optionally) stop and size. The guide charts it on 4h/1h/15m with your entry, stop, the next two take-profit levels and the floor (long: price must stay above) or ceiling (short: price must stay below), shows profit/loss (%, $ and R), checks the 4h/1h/15m/5m trends against your side, and draws one possible path. It also says what to do with the stop (set it, move it to entry at +1R, or trail it). Saved per coin on your device. **Reset · I exited** clears it and shows **Next trade**: the better side right now (short or long) with entry, stop and targets, buttons to open that side's swing trade or fill the calculator, and a box to check another coin.

### 4-hour swing trade
- **With the 4h trend:** trend pullback. Entry in the 50–61.8% zone of the last 4h swing (snapped to an old swing level inside it), stop past the swing that started the move, TP1 at the last swing high/low, TP2 at the 1.618 extension.
- **Against the 4h trend:** break and retest. Waits for a 4h close through the last lower high (long) or higher low (short), enters on the retest, stop 1.5 average 4h candles away.
- **Sideways:** range edge to range middle and far edge.
- **1h, 15m, 5m:** a ✓/✗ check for each, and the entry trigger. ENTER NOW requires price inside the zone and the latest completed 5m candle touching the zone and closing past a previously confirmed 15m swing. At least one faster trend must agree, the 15m trend cannot oppose it, and the second target must offer at least 2R before costs. Countertrend retests use the 0.3% band on the breakout side and the 5m trigger must follow the 4h break. The swing plan is separate from the main Radar signal.

### Paper calculator
The budget includes price movement to the stop, entry and exit fees, estimated slippage, and positive funding costs at the current rate for the hours entered. Projected credits do not increase quantity. Net reward to risk uses the target and stop exit prices separately. A result below 2R after costs fails the paper check. The calculator flags impossible budgets or margin assumptions. It does not model liquidation, variable future funding or actual fills.

### More tools
- **Scanner:** tap Scan, then Scan watchlist. Filter the timestamped snapshot by BUY, SELL, pending retest or pattern. Squeeze checks need a full 24h open-interest change. Reload the scan to update it.
- **News:** headlines for the selected coin and US economic events.

## Free data sources (no API keys)
| Data | Source |
| --- | --- |
| Prices, candles, funding, open interest | Hyperliquid public info API |
| 24h open-interest history (scanner squeeze check) | Binance USD-M futures (OKX as backup) |
| Icons, market cap, volume, supply and all-time high | CoinGecko |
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
- `api/oi.js`, `api/stats.js`, `api/news.js`, `api/events.js`: the other free sources.
- `sw.js`, `manifest.webmanifest`, icons: home-screen app.

## Checks
```
npm test
```

Use Node 18 or newer. No install is required. The API tests use mocked requests and the rule tests exercise the production functions in index.html using deterministic candles. These checks establish behavior only, not profitability.
