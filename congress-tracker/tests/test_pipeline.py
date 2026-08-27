"""Offline end-to-end test of the scoring + advisor pipeline with synthetic data.

Run:  python tests/test_pipeline.py   (from the congress-tracker directory)
No network access required.
"""

from __future__ import annotations

import os
import sys
from datetime import date, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from congress_tracker import advisor, scoring  # noqa: E402
from congress_tracker.models import Trade, clean_ticker, name_key  # noqa: E402
from congress_tracker.sources import parse_amount_range  # noqa: E402

TODAY = date(2026, 8, 27)


class FakePrices:
    """Duck-typed PriceStore backed by in-memory histories."""

    def __init__(self, histories: dict):
        self._h = histories

    def get(self, ticker: str) -> dict:
        return self._h.get(ticker.upper(), {})


def geometric_series(start: date, end: date, initial: float, daily_factor: float) -> dict:
    out, px, d = {}, initial, start
    while d <= end:
        out[d] = px
        px *= daily_factor
        d += timedelta(days=1)
    return out


def make_world():
    start = TODAY - timedelta(days=600)
    histories = {
        "WIN": geometric_series(start, TODAY, 100.0, 1.0021),    # ~+21% per 90d
        "LOSE": geometric_series(start, TODAY, 100.0, 0.99885),  # ~-10% per 90d
        "SPY": geometric_series(start, TODAY, 400.0, 1.0),       # flat benchmark
    }

    def buy(who, ticker, days_ago_pub, size_low=1001, size_high=15000, **kw):
        pub = TODAY - timedelta(days=days_ago_pub)
        return Trade(
            politician=who,
            ticker=ticker,
            tx_type="buy",
            tx_date=pub - timedelta(days=12),
            pub_date=pub,
            party=kw.get("party", "D"),
            chamber=kw.get("chamber", "house"),
            size_low=size_low,
            size_high=size_high,
            owner="spouse",
            source="test",
        )

    trades = []
    for i in range(6):  # winner: 6 aged buys of WIN
        trades.append(buy("Alice Alpha", "WIN", 150 + i * 30))
    for i in range(6):  # loser: 6 aged buys of LOSE
        trades.append(buy("Bob Beta", "LOSE", 150 + i * 30, party="R"))
    for i in range(3):  # too few trades to be ranked
        trades.append(buy("Carol Few", "WIN", 200 + i * 30))
    # fresh disclosure from the winner — should surface as today's buy candidate
    trades.append(buy("Alice Alpha", "WIN", 2, size_low=250001, size_high=500000))
    return trades, FakePrices(histories)


def test_parsing():
    assert parse_amount_range("$1,001 - $15,000") == (1001.0, 15000.0)
    assert parse_amount_range("$50,000,000 +") == (50000000.0, 50000000.0)
    assert parse_amount_range("") == (0.0, 0.0)
    assert clean_ticker("NVDA:US") == "NVDA"
    assert clean_ticker("nvda") == "NVDA"
    assert clean_ticker("BRK.B") == "BRK.B"
    assert clean_ticker("--") == ""
    assert clean_ticker("ABC:JP") == ""
    assert name_key("Hon. Nancy Pelosi") == name_key("Nancy Pelosi")
    assert name_key("Thomas H Tuberville") == name_key("Tommy Tuberville")
    print("ok: parsing")


def test_scoring_and_brief():
    trades, prices = make_world()
    ranked = scoring.evaluate_members(
        trades, prices, today=TODAY, lookback_days=540, min_trades=6, benchmark="SPY"
    )
    names = [s.name for s in ranked]
    assert names == ["Alice Alpha", "Bob Beta"], names
    assert "Carol Few" not in names  # below min_trades
    alice, bob = ranked
    assert alice.score > 0 > bob.score, (alice.score, bob.score)
    assert alice.med_excess_90d > 0.15, alice.med_excess_90d
    assert bob.med_excess_90d < -0.05, bob.med_excess_90d
    assert alice.win_rate_90d == 1.0 and bob.win_rate_90d == 0.0
    print(f"ok: scoring (alice {alice.score:+.3f}, bob {bob.score:+.3f})")

    cfg = {
        "bankroll": 5000, "per_trade_pct": 0.05, "per_trade_max": 500,
        "lookback_days": 540, "min_trades": 6, "top_n": 15, "fresh_days": 5,
        "benchmark": "SPY",
    }
    brief = advisor.build_brief(trades, ranked, prices, cfg, today=TODAY)
    assert "WIN" in brief and "Alice Alpha" in brief
    # fresh trade sized 250K-500K -> mult 2.0 -> base 250 * 2 = 500, capped at 500
    assert "Buy ~$500 of **WIN**" in brief, brief[:2000]
    assert "Robinhood: search **WIN**" in brief
    assert "Leaderboard" in brief and "not financial advice" in brief
    lb = advisor.build_leaderboard_md(ranked, cfg, today=TODAY)
    assert "Alice Alpha" in lb and "Bob Beta" in lb
    print("ok: brief + leaderboard rendering")


def test_no_fresh_trades():
    trades, prices = make_world()
    aged = [t for t in trades if (TODAY - t.pub_date).days > 10]
    ranked = scoring.evaluate_members(aged, prices, today=TODAY, min_trades=6)
    cfg = dict(bankroll=5000, per_trade_pct=0.05, per_trade_max=500, lookback_days=540,
               min_trades=6, top_n=15, fresh_days=5, benchmark="SPY")
    brief = advisor.build_brief(aged, ranked, prices, cfg, today=TODAY)
    assert "Doing nothing is the correct move" in brief
    print("ok: empty-day brief")


if __name__ == "__main__":
    test_parsing()
    test_scoring_and_brief()
    test_no_fresh_trades()
    print("ALL TESTS PASSED")
