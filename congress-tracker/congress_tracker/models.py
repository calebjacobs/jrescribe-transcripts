"""Normalized data model for congressional trade disclosures."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

HONORIFICS = re.compile(r"^(hon\.?|mr\.?|mrs\.?|ms\.?|dr\.?|sen\.?|rep\.?)\s+", re.IGNORECASE)


def clean_name(name: str) -> str:
    """Strip honorifics and collapse whitespace: 'Hon. Nancy Pelosi' -> 'Nancy Pelosi'."""
    name = (name or "").strip()
    while True:
        stripped = HONORIFICS.sub("", name).strip()
        if stripped == name:
            break
        name = stripped
    return re.sub(r"\s+", " ", name)


def name_key(name: str) -> str:
    """Cross-source matching key: last name + first initial.

    'Thomas H Tuberville' and 'Tommy Tuberville' both -> 'tuberville:t'.
    """
    parts = clean_name(name).split()
    if not parts:
        return ""
    last = parts[-1].lower()
    first_initial = parts[0][0].lower() if parts[0] else ""
    return f"{last}:{first_initial}"


_TICKER_RE = re.compile(r"^[A-Z][A-Z0-9.\-]{0,7}$")


def clean_ticker(raw: str) -> str:
    """Normalize a ticker; return '' if it isn't a plausible listed-equity symbol."""
    t = (raw or "").strip().upper()
    if ":" in t:  # CapitolTrades style 'NVDA:US'
        sym, _, suffix = t.partition(":")
        if suffix not in ("", "US"):
            return ""
        t = sym
    t = t.replace("$", "")
    if t in ("", "--", "-", "N/A", "NA", "NONE"):
        return ""
    if not _TICKER_RE.match(t):
        return ""
    return t


@dataclass
class Trade:
    politician: str  # cleaned display name
    ticker: str  # bare US symbol, '' if not a listed equity
    tx_type: str  # 'buy' or 'sell'
    tx_date: date  # when the member (or spouse) traded
    pub_date: date  # when the disclosure became public — earliest date a copier could act
    chamber: str = ""  # 'house' | 'senate' | ''
    party: str = ""  # 'D' | 'R' | 'I' | ''
    state: str = ""
    asset_name: str = ""
    asset_type: str = "stock"  # 'stock' | 'stock-options' | 'other'
    size_low: float = 0.0  # disclosed range in USD
    size_high: float = 0.0
    owner: str = ""  # 'self' | 'spouse' | 'joint' | 'child' | ''
    source: str = ""

    @property
    def size_mid(self) -> float:
        if self.size_low and self.size_high:
            return (self.size_low + self.size_high) / 2
        return self.size_low or self.size_high or 0.0

    @property
    def staleness_days(self) -> int:
        """Days between the member's trade and the public getting to see it."""
        return (self.pub_date - self.tx_date).days

    def dedup_key(self) -> tuple:
        return (
            name_key(self.politician),
            self.ticker,
            self.tx_date.isoformat(),
            self.tx_type,
            (self.owner or "").lower()[:2],
            int(self.size_low // 1000),
        )

    def to_dict(self) -> dict:
        return {
            "politician": self.politician,
            "ticker": self.ticker,
            "tx_type": self.tx_type,
            "tx_date": self.tx_date.isoformat(),
            "pub_date": self.pub_date.isoformat(),
            "chamber": self.chamber,
            "party": self.party,
            "state": self.state,
            "asset_name": self.asset_name,
            "asset_type": self.asset_type,
            "size_low": self.size_low,
            "size_high": self.size_high,
            "owner": self.owner,
            "source": self.source,
        }


@dataclass
class MemberStats:
    """Post-disclosure performance of copying one member's disclosed buys."""

    name: str
    party: str = ""
    chamber: str = ""
    n_buys: int = 0  # scoreable buy disclosures in the lookback window
    n_scored_90d: int = 0  # buys old enough to have a 90-day outcome
    avg_excess_90d: float = 0.0  # mean 90-day return minus benchmark, entered at pub_date
    med_excess_90d: float = 0.0
    win_rate_90d: float = 0.0  # share of buys that beat the benchmark over 90 days
    avg_open_excess: float = 0.0  # mean excess return from pub_date to latest close
    score: float = 0.0
    tickers: list = field(default_factory=list)
