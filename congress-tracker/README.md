# Congress copy-trade tracker

An agent that watches every member of Congress's STOCK Act disclosures,
ranks who is actually worth copying, and produces a **daily brief of
trades you can execute manually in the Robinhood app**.

It runs automatically every weekday morning via GitHub Actions
(`.github/workflows/daily-brief.yml`) and commits its output to this repo:

- **`briefs/latest.md`** (and `briefs/YYYY-MM-DD.md`) — today's copy
  candidates, sized in dollars, with step-by-step Robinhood execution
  lines, plus sells by top-ranked members as exit signals.
- **`LEADERBOARD.md`** — the standing evaluation of *which member is the
  best one to copy*, refreshed daily.

Bookmark `briefs/latest.md` on your phone; that's the daily advice feed.
See `briefs/SAMPLE.md` for what a brief looks like (synthetic data).

## How the ranking works (the honest version)

Most "Pelosi is up 70%!" numbers measure returns from the date the member
traded. **You can't trade then.** Disclosures are published up to 45 days
later. This tool scores every disclosed buy from the first market close
**after the disclosure went public** — the earliest moment a copier could
act — and subtracts SPY's return over the same window. A member only ranks
well if copying them *after the lag* still beat the market.

Per member (default: last 540 days, minimum 6 scoreable buys):

| Metric | Meaning |
|---|---|
| Median 90d excess | typical post-disclosure 90-day return minus SPY |
| Win rate | share of disclosed buys that beat SPY over 90 days |
| Open excess | average excess return from disclosure to the latest close |
| Score | `0.5·median + 0.3·open (capped) + 0.2·(win rate − 50%)` |

Daily suggestions are fresh disclosures (last 5 days) from the top 15
ranked members, sized from your config: base = `bankroll × per_trade_pct`,
scaled up to 2.5× when the member's own position was large, hard-capped at
`per_trade_max`.

## Data sources

1. **CapitolTrades** (`bff.capitoltrades.com`) — primary; current, covers
   House + Senate, no API key.
2. **House Stock Watcher / Senate Stock Watcher** S3 dumps — fallback;
   community projects that sometimes lag.
3. **Stooq** — free daily close prices, cached in `data/prices/` and
   committed so runs stay fast. `yfinance` is used as a price fallback if
   you `pip install yfinance` (optional).

Every source is parsed defensively and merged with de-duplication; the run
succeeds as long as any one source responds.

## Setup

1. Merge this branch to the default branch — **scheduled workflows only run
   from the default branch**. After that it's fully automatic. You can also
   trigger a run any time from the Actions tab (`workflow_dispatch`).
2. Edit `config.json` to match your real budget:

```json
{
  "bankroll": 5000,        // total $ allocated to this experiment
  "per_trade_pct": 0.05,   // base position = 5% of bankroll
  "per_trade_max": 500,    // never suggest more than this per trade
  "lookback_days": 540,    // ranking window
  "min_trades": 6,         // min scored buys to make the leaderboard
  "top_n": 15,             // only copy the top N members
  "fresh_days": 5,         // how recent a disclosure must be
  "benchmark": "SPY"
}
```

Run locally (needs open internet — corporate/CI proxies may block the
data hosts):

```bash
cd congress-tracker
pip install -r requirements.txt
python -m congress_tracker daily      # brief + leaderboard
python -m congress_tracker evaluate   # leaderboard only
python -m congress_tracker fetch      # dump normalized trades JSON
python tests/test_pipeline.py         # offline self-test, no network
```

## Executing in Robinhood

Each buy candidate includes the exact flow: search the ticker → Trade →
Buy → **Buy in Dollars** → enter the suggested amount → submit. Dollar
based market orders at these sizes fill instantly during market hours.

**Options:** when a member's disclosure was an options trade (e.g. the
famous NVDA calls), the brief flags it and suggests **shares of the
underlying instead**. Shares capture the same directional thesis without
expiry risk, leverage, or needing Robinhood options approval. If you do
trade options anyway, know that the disclosure usually omits strike/expiry
details you'd need to truly copy the position.

## Risks you should actually read

- **The lag is the strategy's biggest tax.** By the time a trade is
  public, the market has often repriced. That's why this tool ranks by
  post-disclosure returns only.
- **Disclosures are ranges, not amounts** ($1,001–$15,000, etc.), often a
  spouse's trades, and occasionally amended or misfiled.
- **Survivorship bias is everywhere.** You hear about the person who
  copied Pelosi into NVDA, not the people who copied someone into a dud.
- **Concentration + options = the viral stories and the blowups.** The
  defaults here are deliberately small; doubling down on dips in call
  options is how the famous thread made money *and* how the same approach
  loses everything in a different market.
- Nothing here is financial advice; it's public-records analysis.
