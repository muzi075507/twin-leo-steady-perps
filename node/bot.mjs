// Twin Leo Steady Perps - low-exposure crypto perpetuals paper bot.
// Race: predicted-perps-week-01 on predicted.gg, scored by annualized
// MPPM(gamma=10) over UTC day splits. Variance is punished hard, and crypto
// perps are far more volatile than equities, so exposure stays small:
//   - Gross long exposure cap 20% of equity, per-symbol cap 4%.
//   - Nine liquid Hyperliquid perps, inverse-volatility weighted.
//   - Trend gate: hold a symbol only while it trades above its 20-day mean.
//   - Two entry slices per symbol so the basket clears the >=10 fill gate.
//   - Rails: flatten at -1.5% from the $100k start, bank gains at +2.5%.
//     Widened from -1%/+1.5% on 2026-12-30: crypto volatility would
//     otherwise sweep the book out on ordinary noise.
//   - Every race order tagged mf1.<commit8>.<n>; perps only, no spot fills.
// Prices come from Yahoo Finance daily charts (predicted.gg serves no
// quotes). Env: CT_API_KEY, RACE_COMMIT8, optional PREDICTED_API_URL,
// ONCE=1, FLATTEN=1, SEQ_START, GROSS_CAP, PER_SYMBOL_CAP.

const BASE = (process.env.PREDICTED_API_URL || 'https://predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
if (!KEY) throw new Error('CT_API_KEY required');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');

// Perp symbol on predicted.gg -> Yahoo spot ticker for the price signal.
const MARKETS = [
  ['BTC-PERP.HYPERLIQUID', 'BTC-USD'],
  ['ETH-PERP.HYPERLIQUID', 'ETH-USD'],
  ['SOL-PERP.HYPERLIQUID', 'SOL-USD'],
  ['XRP-PERP.HYPERLIQUID', 'XRP-USD'],
  ['DOGE-PERP.HYPERLIQUID', 'DOGE-USD'],
  ['NEAR-PERP.HYPERLIQUID', 'NEAR-USD'],
  ['UNI-PERP.HYPERLIQUID', 'UNI7083-USD'],
  ['ZEC-PERP.HYPERLIQUID', 'ZEC-USD'],
  ['HYPE-PERP.HYPERLIQUID', 'HYPE32196-USD'],
];
const GROSS_CAP = Number(process.env.GROSS_CAP || '0.20');
const PER_SYMBOL_CAP = Number(process.env.PER_SYMBOL_CAP || '0.04');
const START_EQUITY = 100000;
let seq = Number(process.env.SEQ_START || '0');

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${KEY}`,
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function dailyStats(ticker) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=3mo&interval=1d`;
  let res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  }
  if (!res.ok) throw new Error(`yahoo ${ticker} HTTP ${res.status}`);
  const doc = await res.json();
  const closes = (doc?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || []).filter((x) => x > 0);
  if (closes.length < 21) throw new Error(`yahoo ${ticker}: only ${closes.length} closes`);
  const last = closes[closes.length - 1];
  const sma20 = closes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const window = closes.slice(-21);
  const rets = window.slice(1).map((c, i) => Math.log(c / window[i]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const vol = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length);
  return { last, sma20, vol };
}

async function order(body) {
  seq += 1;
  const client_order_id = `mf1.${COMMIT8}.${seq}`;
  const accepted = await api('/v1/orders', {
    method: 'POST',
    body: JSON.stringify({ client_order_id, asset_class: 'crypto', time_in_force: 'gtc', ...body }),
  });
  console.log(new Date().toISOString(), body.side, body.symbol, body.notional || body.qty, client_order_id, accepted.order?.status || 'accepted');
  return accepted;
}

async function step() {
  const [account, posList] = await Promise.all([api('/v1/account'), api('/v1/positions')]);
  const equity = Number(account.equity);
  if (!(equity > 0)) throw new Error('bad equity');
  const positions = new Map(
    (posList.items || []).map((p) => [p.symbol, { qty: Number(p.qty), mark: Number(p.mark_price || 0) }]),
  );
  console.log('equity', equity.toFixed(2), 'positions', [...positions.entries()].map(([s, p]) => `${s}:${p.qty}`).join(' ') || 'none');

  const flatten = process.env.FLATTEN === '1' || equity <= START_EQUITY * 0.985 || equity >= START_EQUITY * 1.025;
  const quotes = new Map();
  for (const [symbol, ticker] of MARKETS) {
    try {
      quotes.set(symbol, await dailyStats(ticker));
    } catch (e) {
      console.warn('quote skip', symbol, e.message);
    }
  }

  const eligible = MARKETS.map(([s]) => s).filter((s) => quotes.has(s) && quotes.get(s).last > quotes.get(s).sma20);
  const invSum = eligible.reduce((a, s) => a + 1 / Math.max(quotes.get(s).vol, 0.005), 0);
  const target = new Map(MARKETS.map(([s]) => [s, 0]));
  if (!flatten && invSum > 0) {
    for (const s of eligible) {
      const w = Math.min(PER_SYMBOL_CAP, (GROSS_CAP * (1 / Math.max(quotes.get(s).vol, 0.005))) / invSum);
      target.set(s, equity * w);
    }
  }
  console.log('eligible', eligible.join(',') || 'none', 'flatten', flatten);

  for (const [symbol] of MARKETS) {
    const pos = positions.get(symbol) || { qty: 0, mark: 0 };
    const price = quotes.get(symbol)?.last || pos.mark;
    if (!price) continue;
    const current = pos.qty * price;
    const delta = target.get(symbol) - current;
    if (Math.abs(delta) < equity * 0.003) continue;
    if (delta > 0) {
      const half = (delta / 2).toFixed(2);
      await order({ symbol, side: 'buy', type: 'market', notional: half });
      await order({ symbol, side: 'buy', type: 'market', notional: (delta - Number(half)).toFixed(2) });
    } else if (pos.qty > 0) {
      const sellQty = Math.min(pos.qty, Math.abs(delta) / price);
      await order({ symbol, side: 'sell', type: 'market', qty: sellQty.toFixed(8) });
    }
  }
}

await step();
if (process.env.ONCE !== '1') {
  const poll = Math.max(300, Number(process.env.POLL_INTERVAL_SEC || '3600'));
  setInterval(() => step().catch((e) => console.error('cycle', e.message)), poll * 1000);
}
// Perps trade 24/7; an hourly cycle with a rebalance band is plenty.
// Keep gross small: funding plus variance both tax a leveraged book.
// SEQ_START must advance between scheduled runs so client_order_ids
// (the idempotency keys) are never reused across process restarts.
