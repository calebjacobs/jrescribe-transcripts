"""Rank members of Congress by how profitable *copying* them would have been.

Crucial framing: a copier cannot enter when the member traded — only when the
disclosure went public (up to 45 days later under the STOCK Act). So every
trade is scored from its publication date, not its transaction date, and
returns are measured net of the benchmark (SPY) over the same window. That is
the honest test of "should I copy this person", and it is a much higher bar
than the headline "their portfolio was up X%" numbers.
"""

from __future__ import annotations

import logging
from collections import Counter, defaultdict
from datetime import date, timedelta
from statistics import mean, median

from .models import MemberStats, Trade, name_key
from .prices import PriceStore, latest_price, price_on_or_after

log = logging.getLogger(__name__)

HORIZON_DAYS = 90
MAX_DISTINCT_TICKERS = 400  # cap price downloads per run


def scoreable_buys(trades: list[Trade], lookback_days: int, today: date) -> list[Trade]:
    cutoff = today - timedelta(days=lookback_days)
    return [
        t
        for t in trades
        if t.tx_type == "buy"
        and t.ticker
        and t.asset_type in ("stock", "stock-options")
        and cutoff <= t.pub_date <= today
    ]


def evaluate_members(
    trades: list[Trade],
    prices: PriceStore,
    today: date | None = None,
    lookback_days: int = 540,
    min_trades: int = 6,
    benchmark: str = "SPY",
) -> list[MemberStats]:
    today = today or date.today()
    buys = scoreable_buys(trades, lookback_days, today)

    # Bound the number of price series we download.
    freq = Counter(t.ticker for t in buys)
    kept_tickers = {t for t, _ in freq.most_common(MAX_DISTINCT_TICKERS)}
    dropped = len(freq) - len(kept_tickers)
    if dropped > 0:
        log.info("price budget: skipping %d rarely-traded tickers", dropped)
    buys = [t for t in buys if t.ticker in kept_tickers]

    bench_hist = prices.get(benchmark)
    if not bench_hist:
        raise RuntimeError(f"no price history for benchmark {benchmark}")

    by_member: dict[str, list[Trade]] = defaultdict(list)
    display: dict[str, Trade] = {}
    for t in buys:
        k = name_key(t.politician)
        by_member[k].append(t)
        # keep the richest metadata for display (party/chamber often only in one source)
        if k not in display or (t.party and not display[k].party):
            display[k] = t

    results: list[MemberStats] = []
    for k, member_trades in by_member.items():
        excess_90: list[float] = []
        open_excess: list[float] = []
        tickers: set[str] = set()
        for t in member_trades:
            hist = prices.get(t.ticker)
            entry = price_on_or_after(hist, t.pub_date)
            bench_entry = price_on_or_after(bench_hist, t.pub_date)
            if not entry or not bench_entry:
                continue
            entry_date, entry_px = entry
            _, bench_entry_px = bench_entry
            tickers.add(t.ticker)

            last = latest_price(hist)
            bench_last = latest_price(bench_hist)
            if last and bench_last and last[1] > 0:
                open_ret = last[1] / entry_px - 1
                bench_open = bench_last[1] / bench_entry_px - 1
                open_excess.append(open_ret - bench_open)

            horizon_target = entry_date + timedelta(days=HORIZON_DAYS)
            if horizon_target <= today:
                exit_ = price_on_or_after(hist, horizon_target)
                bench_exit = price_on_or_after(bench_hist, horizon_target)
                if exit_ and bench_exit:
                    ret = exit_[1] / entry_px - 1
                    bench_ret = bench_exit[1] / bench_entry_px - 1
                    excess_90.append(ret - bench_ret)

        if len(excess_90) < min_trades:
            continue

        d = display[k]
        wins = sum(1 for x in excess_90 if x > 0)
        stats = MemberStats(
            name=d.politician,
            party=d.party,
            chamber=d.chamber,
            n_buys=len(member_trades),
            n_scored_90d=len(excess_90),
            avg_excess_90d=mean(excess_90),
            med_excess_90d=median(excess_90),
            win_rate_90d=wins / len(excess_90),
            avg_open_excess=mean(open_excess) if open_excess else 0.0,
            tickers=sorted(tickers),
        )
        stats.score = composite_score(stats)
        results.append(stats)

    results.sort(key=lambda s: s.score, reverse=True)
    return results


def composite_score(s: MemberStats) -> float:
    """Heuristic blend. Median 90-day excess return carries most weight (robust
    to one lucky moonshot); open excess rewards trades still working; win rate
    rewards consistency. Values are decimal returns, so scores are small."""
    open_component = max(-1.0, min(1.0, s.avg_open_excess))
    return 0.5 * s.med_excess_90d + 0.3 * open_component + 0.2 * (s.win_rate_90d - 0.5)
