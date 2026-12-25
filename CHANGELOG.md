# NAZ RADAR changes

## 2026-12-25 · Practice and priority pings

- Added visual and optional sound alerts for aligned Strict retests with at least 2× volume and 3R. Stale, repeated and replay signals do not ping.
- Shared one signal engine across Radar and a scheduled five-market paper model. Added next-open fills, risk limits, performance split by side, journal and a separate historical 24h replay.
- Added on-device CSV review without logins or real orders. Added simulation, priority and import tests.

## 2026-12-25 · Strict signals

- Enabled the same strict default on Radar, Plan and Scan. Added an explanation for each rejected setup, a calculator shortcut for qualifying setups and a saved Classic comparison option.
- Require aligned 4h, 1h and 15m trends, a fresh volume-confirmed retest, a completed 5m close in range and at least 2R to the first marked target after modeled fees and slippage. Higher lows alone remain watch conditions.
- Added long and short tests for expired signals, late entries, missing data, opposing trends, insufficient reward and lost levels.

## 2026-12-25 · Radar reliability

- Placed the two 4h levels, next 1h close, bid/ask split and timeframe trends above the chart. Added a closed-candle checklist and a Scan tab with SELL, BUY and retest filters.
- Required strict swings and a true high-volume crossing. Reset failed retests and disallow a higher-low turn if the pullback touched the prior low.
- Limited swing entries to the actual zone, with a completed 5m touch and trigger after the 15m swing confirmation. Require one agreeing faster timeframe, no opposing 15m trend and 2R to TP2 before costs.
- Stopped live ticks from creating closed candles. Isolated concurrent coin loads, cleared failed feeds, restored cached news by symbol, reduced duplicate market requests and preserved unsaved guide values during refreshes.
- Included modeled costs in paper sizing, separated net and gross R and added margin and input checks. Labeled projected guide levels and removed claims that Radar knows if a stop filled.
- Added tests for both trading directions, data freshness, API failures and paper arithmetic. Retained existing storage keys, the ten-coin limit and Frankfurt deployment.
