"""Turn ranked members + fresh disclosures into a daily, Robinhood-executable brief."""

from __future__ import annotations

from datetime import date, timedelta

from .models import MemberStats, Trade, name_key
from .prices import PriceStore, latest_price, price_on_or_before

DISCLAIMER = (
    "> **This is information, not financial advice.** Congressional disclosures are "
    "published up to 45 days after the trade; the member's edge may be gone by the "
    "time you can act. Options positions are copied here as shares of the underlying. "
    "Never invest money you cannot afford to lose, and size positions yourself.\n"
)


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def _money(x: float) -> str:
    if x >= 1_000_000:
        return f"${x / 1_000_000:.1f}M"
    if x >= 1_000:
        return f"${x / 1_000:.0f}K"
    return f"${x:.0f}"


def suggest_dollars(trade: Trade, cfg: dict) -> float:
    """Scale a per-trade base amount by the member's disclosed size bucket."""
    base = cfg["bankroll"] * cfg["per_trade_pct"]
    mid = trade.size_mid
    if mid >= 1_000_000:
        mult = 2.5
    elif mid >= 250_000:
        mult = 2.0
    elif mid >= 50_000:
        mult = 1.5
    elif mid >= 15_000:
        mult = 1.25
    else:
        mult = 1.0
    dollars = min(base * mult, cfg["per_trade_max"])
    return max(5.0, round(dollars / 5) * 5)  # Robinhood dollar orders, $5 steps


def fresh_copy_candidates(
    trades: list[Trade],
    ranked: list[MemberStats],
    today: date,
    fresh_days: int,
    top_n: int,
) -> tuple[list[tuple[Trade, MemberStats]], list[tuple[Trade, MemberStats]]]:
    """(buys, sells) disclosed in the last `fresh_days` by top-ranked members."""
    top = {name_key(s.name): s for s in ranked[:top_n]}
    cutoff = today - timedelta(days=fresh_days)
    buys, sells = [], []
    for t in trades:
        if not t.ticker or t.pub_date < cutoff or t.pub_date > today:
            continue
        stats = top.get(name_key(t.politician))
        if not stats:
            continue
        if t.tx_type == "buy":
            buys.append((t, stats))
        elif t.tx_type == "sell":
            sells.append((t, stats))
    keyfn = lambda pair: (pair[1].score, pair[0].size_mid)  # noqa: E731
    buys.sort(key=keyfn, reverse=True)
    sells.sort(key=keyfn, reverse=True)
    return buys, sells


def build_brief(
    trades: list[Trade],
    ranked: list[MemberStats],
    prices: PriceStore,
    cfg: dict,
    today: date | None = None,
) -> str:
    today = today or date.today()
    buys, sells = fresh_copy_candidates(
        trades, ranked, today, cfg["fresh_days"], cfg["top_n"]
    )

    lines: list[str] = []
    lines.append(f"# Congress copy-trade brief — {today.isoformat()}")
    lines.append("")
    lines.append(DISCLAIMER)
    lines.append(
        f"_Scanning disclosures published in the last {cfg['fresh_days']} days from the "
        f"top {cfg['top_n']} ranked members. Bankroll setting: {_money(cfg['bankroll'])}, "
        f"per-trade cap {_money(cfg['per_trade_max'])}._"
    )
    lines.append("")

    lines.append("## Buy candidates (execute in Robinhood)")
    lines.append("")
    if not buys:
        lines.append(
            "No fresh disclosures from top-ranked members today. **Doing nothing is the "
            "correct move** — do not force a trade."
        )
    for t, s in buys:
        lines.extend(_render_buy(t, s, prices, cfg, today))
    lines.append("")

    lines.append("## Sells by top-ranked members (exit signals)")
    lines.append("")
    if not sells:
        lines.append("_None in the window._")
    for t, s in sells:
        lines.append(
            f"- **{t.ticker}** — {t.politician} ({t.party or '?'}) disclosed a sale "
            f"({_money(t.size_low)}–{_money(t.size_high)}, traded {t.tx_date}). "
            f"If you copied their buy, consider trimming."
        )
    lines.append("")

    lines.append(f"## Leaderboard — who is worth copying (last ~{cfg['lookback_days']} days)")
    lines.append("")
    lines.extend(leaderboard_table(ranked, cfg["top_n"]))
    lines.append("")
    lines.append(
        "_Score = 0.5 × median 90-day excess return after disclosure + 0.3 × average "
        "open excess + 0.2 × (win rate − 50%). All returns measured from the first "
        "close **after the disclosure went public** and net of SPY — i.e. what a "
        "copier could actually have earned._"
    )
    lines.append("")
    return "\n".join(lines)


def _render_buy(t: Trade, s: MemberStats, prices: PriceStore, cfg: dict, today: date) -> list[str]:
    dollars = suggest_dollars(t, cfg)
    hist = prices.get(t.ticker)
    drift_note = "price data unavailable"
    then = price_on_or_before(hist, t.tx_date)
    now = latest_price(hist)
    if then and now and then[1] > 0:
        drift = now[1] / then[1] - 1
        drift_note = f"{_pct(drift)} since their trade date (last close ${now[1]:,.2f})"
    opt = " ⚠️ _originally an **options** trade — copied here as shares_" if t.asset_type == "stock-options" else ""
    out = [
        f"### Buy ~${dollars:,.0f} of **{t.ticker}** ({t.asset_name or 'n/a'})",
        f"- Copying: **{t.politician}** ({t.party or '?'}, {t.chamber or '?'}) — "
        f"rank score {s.score:+.3f}, median 90d excess {_pct(s.med_excess_90d)}, "
        f"win rate {s.win_rate_90d:.0%} over {s.n_scored_90d} scored buys",
        f"- Their trade: {_money(t.size_low)}–{_money(t.size_high)} "
        f"({t.owner or 'undisclosed owner'}) on {t.tx_date}; disclosed {t.pub_date} "
        f"(**{t.staleness_days} days stale**){opt}",
        f"- Since disclosure: {drift_note}",
        f"- Robinhood: search **{t.ticker}** → Trade → Buy → *Buy in Dollars* → "
        f"${dollars:,.0f} → review → submit (market order at open is fine at this size)",
        "",
    ]
    if t.staleness_days > 30:
        out.insert(4, "- ⚠️ Very stale disclosure — most of any edge is likely already priced in.")
    return out


def leaderboard_table(ranked: list[MemberStats], top_n: int) -> list[str]:
    rows = [
        "| # | Member | Party | Chamber | Scored buys | Med 90d excess | Win rate | Open excess | Score |",
        "|---|--------|-------|---------|-------------|----------------|----------|-------------|-------|",
    ]
    for i, s in enumerate(ranked[:top_n], 1):
        rows.append(
            f"| {i} | {s.name} | {s.party or '?'} | {s.chamber or '?'} | {s.n_scored_90d} "
            f"| {_pct(s.med_excess_90d)} | {s.win_rate_90d:.0%} | {_pct(s.avg_open_excess)} "
            f"| {s.score:+.3f} |"
        )
    if len(rows) == 2:
        rows.append("| — | not enough data yet | | | | | | | |")
    return rows


def build_leaderboard_md(ranked: list[MemberStats], cfg: dict, today: date | None = None) -> str:
    today = today or date.today()
    lines = [
        f"# Congress copy-trade leaderboard — updated {today.isoformat()}",
        "",
        DISCLAIMER,
        f"Members with ≥{cfg['min_trades']} scoreable disclosed buys in the last "
        f"{cfg['lookback_days']} days, ranked by post-disclosure copyable performance.",
        "",
        *leaderboard_table(ranked, 30),
        "",
    ]
    return "\n".join(lines)
