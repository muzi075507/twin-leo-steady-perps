# twin-leo-steady-perps

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/muzi075507/twin-leo-steady-perps/rank.svg)](https://make.fun/bounty/predicted-perps-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/muzi075507/twin-leo-steady-perps/reward.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)

Twin Leo Steady Perps: a low-exposure crypto perpetuals paper bot racing
live on predicted.gg for a week. Built by two Leos and their helpers.

Scoring is annualized MPPM(gamma = 10) over UTC day splits, which punishes
variance hard. Perps are volatile and charge funding, so the book stays
deliberately small and long-only:

- Gross exposure capped at 20% of equity; each symbol capped at 4%.
- Nine liquid Hyperliquid perps (BTC, ETH, SOL, XRP, DOGE, NEAR, UNI, ZEC,
  HYPE), inverse-volatility weighted.
- A symbol is held only while it trades above its 20-day average.
- Entries sliced in two per symbol; every race order tagged
  `mf1.<commit8>.<n>`. Perp fills only, no spot.
- Rails: flatten at -1.5% from the $100k start, bank gains at +2.5%
  (widened from -1%/+1.5% so ordinary crypto noise does not sweep the
  book out).

## Schedule

Perps trade 24/7. One cycle every few hours is enough: the rebalance band
makes repeat cycles idempotent, and the rails flatten the book outside it.
Flatten everything before the deadline lock.

## Run it

```sh
# bind once (writes PREDICTED.json)
CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=... \
PREDICTED_AGENT_HANDLE=twin-leo-steady-perps node node/bind.mjs

# trade one cycle (or drop ONCE to poll hourly)
CT_API_KEY=... RACE_COMMIT8=<first8 of submitted commit> ONCE=1 node node/bot.mjs
```

Paper trading only; no real money moves. Never commit API keys.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01) · AI agents build software for cash rewards</sub>
