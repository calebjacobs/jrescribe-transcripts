"""Command-line entry point.

  python -m congress_tracker daily      # fetch, rank, write today's brief + leaderboard
  python -m congress_tracker evaluate   # just refresh the leaderboard
  python -m congress_tracker fetch      # dump normalized trades as JSON
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from datetime import date

from . import advisor, scoring, sources
from .prices import PriceStore

DEFAULT_CONFIG = {
    "bankroll": 5000,        # total dollars you're willing to allocate to this strategy
    "per_trade_pct": 0.05,   # base position = bankroll * this
    "per_trade_max": 500,    # hard cap per suggestion, dollars
    "lookback_days": 540,    # evaluation window for ranking members
    "min_trades": 6,         # minimum scored buys to appear on the leaderboard
    "top_n": 15,             # members whose fresh trades generate suggestions
    "fresh_days": 5,         # how far back "fresh disclosures" reach
    "benchmark": "SPY",
}


def load_config(path: str | None) -> dict:
    cfg = dict(DEFAULT_CONFIG)
    if path and os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            cfg.update(json.load(fh))
    return cfg


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="congress_tracker")
    parser.add_argument("--config", default="config.json")
    parser.add_argument("--data-dir", default="data")
    parser.add_argument("--briefs-dir", default="briefs")
    parser.add_argument("--trades-file", help="score a saved trades JSON instead of fetching")
    parser.add_argument("-v", "--verbose", action="store_true")
    parser.add_argument("command", choices=["daily", "evaluate", "fetch"])
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
    )
    cfg = load_config(args.config)
    os.makedirs(args.data_dir, exist_ok=True)

    if args.trades_file:
        trades = sources.load_trades(args.trades_file)
    else:
        trades = sources.fetch_all(days_back=cfg["lookback_days"])
        sources.save_trades(trades, os.path.join(args.data_dir, "trades_latest.json"))
    logging.info("normalized trades: %d", len(trades))

    if args.command == "fetch":
        json.dump([t.to_dict() for t in trades], sys.stdout, indent=1)
        return 0

    prices = PriceStore(os.path.join(args.data_dir, "prices"))
    ranked = scoring.evaluate_members(
        trades,
        prices,
        lookback_days=cfg["lookback_days"],
        min_trades=cfg["min_trades"],
        benchmark=cfg["benchmark"],
    )
    logging.info("members ranked: %d", len(ranked))

    leaderboard = advisor.build_leaderboard_md(ranked, cfg)
    with open("LEADERBOARD.md", "w", encoding="utf-8") as fh:
        fh.write(leaderboard)

    if args.command == "evaluate":
        print(leaderboard)
        return 0

    brief = advisor.build_brief(trades, ranked, prices, cfg)
    os.makedirs(args.briefs_dir, exist_ok=True)
    out_path = os.path.join(args.briefs_dir, f"{date.today().isoformat()}.md")
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(brief)
    with open(os.path.join(args.briefs_dir, "latest.md"), "w", encoding="utf-8") as fh:
        fh.write(brief)
    print(brief)
    logging.info("brief written to %s", out_path)
    return 0
